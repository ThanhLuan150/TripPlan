import axios from "axios";
import env from "../config/env.js";
import { getLocationFromNameLocation } from "../utils/geocode.js";
import { isDomesticLocation } from "../utils/provinces.js";
import { stripAccents } from "../utils/searchPattern.js";

// AI-011: what OpenStreetMap contributors mapped at and around a place (Overpass API, no key). A tag of the place
// itself or a mapped facility close by becomes a fact; anything else (stairs or a lift somewhere around) is only
// reported as an observation with its distance, never as a property of the place. Nothing is guessed.

const RADIUS = 400;
const TOILET_M = 200;
const AROUND_M = 150;
const EARTH_M = 6371000;
const TAG_STATUS = { yes: "yes", designated: "yes", limited: "limited", no: "no" };

export const plain = (value) => stripAccents(String(value ?? "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export const distanceM = (a, b) => {
    const rad = Math.PI / 180;
    const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.round(Math.sqrt(x * x + y * y) * EARTH_M);
};

const positionOf = (element) => {
    const lat = element.lat ?? element.center?.lat;
    const lon = element.lon ?? element.center?.lon;
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
};

// the mapped element that carries the name of the place: exact name first, then the closest partial one
export const findPlace = (elements, name) => {
    const wanted = plain(name);
    const scored = [];
    for (const element of elements) {
        const names = [element.tags?.name, element.tags?.["name:vi"], element.tags?.["name:en"]].map(plain).filter(Boolean);
        const exact = names.includes(wanted);
        const partial = names.some((n) => Math.min(n.length, wanted.length) >= 6 && (n.includes(wanted) || wanted.includes(n)));
        if (exact || partial) scored.push({ element, score: exact ? 0 : 1 });
    }
    return scored.sort((a, b) => a.score - b.score || a.element.distance - b.element.distance)[0]?.element;
};

const tagFact = (category, value, tag) => (TAG_STATUS[value] ? { category, status: TAG_STATUS[value], code: "place_tag", tag: `${tag}=${value}` } : null);

export const readElements = (elements, origin, name) => {
    const located = elements
        .map((element) => ({ ...element, tags: element.tags ?? {}, position: positionOf(element) }))
        .filter((element) => element.position)
        .map((element) => ({ ...element, distance: distanceM(origin, element.position) }))
        .sort((a, b) => a.distance - b.distance);
    const place = findPlace(located, name);
    const facts = [];
    const observations = [];
    const tags = place?.tags ?? {};

    facts.push(
        tagFact("wheelchair", tags.wheelchair, "wheelchair"),
        tagFact("accessible_restroom", tags["toilets:wheelchair"], "toilets:wheelchair"),
        tagFact("elevator", tags.elevator, "elevator"),
    );
    if (tags.changing_table === "yes") facts.push({ category: "family_friendly", status: "yes", code: "place_tag", tag: "changing_table=yes" });
    if (tags.step_count) observations.push({ type: "place_steps", value: String(tags.step_count).slice(0, 10) });
    if (tags.ele) observations.push({ type: "elevation", value: String(tags.ele).slice(0, 10) });

    const others = located.filter((element) => element !== place);
    const toilet = others.find((e) => e.tags.amenity === "toilets" && e.distance <= TOILET_M && TAG_STATUS[e.tags.wheelchair]);
    if (toilet && !facts.some((f) => f?.category === "accessible_restroom")) {
        facts.push({ category: "accessible_restroom", status: TAG_STATUS[toilet.tags.wheelchair], code: "nearby_toilet", distanceM: toilet.distance, tag: `wheelchair=${toilet.tags.wheelchair}` });
    }
    const stops = others.filter((e) => e.tags.highway === "bus_stop" || e.tags.public_transport === "platform" || ["station", "tram_stop", "halt"].includes(e.tags.railway));
    const tagged = stops.find((e) => TAG_STATUS[e.tags.wheelchair]);
    if (tagged) {
        facts.push({ category: "public_transport", status: TAG_STATUS[tagged.tags.wheelchair], code: "nearby_stop", distanceM: tagged.distance, tag: `wheelchair=${tagged.tags.wheelchair}` });
    }
    if (stops.length) observations.push({ type: "nearest_stop", distanceM: stops[0].distance, value: String(stops[0].tags.name ?? "").slice(0, 80) });

    const around = others.filter((e) => e.distance <= AROUND_M);
    for (const [highway, type] of [["steps", "steps_nearby"], ["elevator", "elevator_nearby"]]) {
        const found = around.filter((e) => e.tags.highway === highway);
        if (found.length) observations.push({ type, distanceM: found[0].distance, count: found.length });
    }
    return { matched: Boolean(place), placeName: place?.tags.name ?? null, facts: facts.filter(Boolean), observations, url: place ? `https://www.openstreetmap.org/${place.type}/${place.id}` : null };
};

const query = ({ lat, lon }) => {
    const around = `(around:${RADIUS},${lat},${lon})`;
    return `[out:json][timeout:20];(nwr${around}["name"];nwr${around}["wheelchair"];nwr${around}["highway"~"^(steps|elevator|bus_stop)$"];nwr${around}["public_transport"="platform"];nwr${around}["amenity"="toilets"];);out center tags 400;`;
};

const coordinates = async ({ name, province, latitude, longitude }) => {
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
    const found = await getLocationFromNameLocation(name, province, !province || isDomesticLocation(province));
    const lat = Number(found?.latitude);
    const lon = Number(found?.longitude);
    return found && Number.isFinite(lat) && Number.isFinite(lon) ? { latitude: lat, longitude: lon, address: found.location ?? "" } : null;
};

// -> { openData: { status, fetchedAt, facts, observations, url }, latitude?, longitude?, address?, matched }
export const lookup = async (destination, now = new Date()) => {
    const empty = { facts: [], observations: [], url: null };
    const at = await coordinates(destination);
    if (!at) return { openData: { status: "not_located", fetchedAt: now, ...empty }, matched: false };
    try {
        const res = await axios.post(env.overpassUrl, new URLSearchParams({ data: query({ lat: at.latitude, lon: at.longitude }) }), {
            headers: { "User-Agent": "Aloca-backend/1.0 (trip planner)" },
            timeout: 25000,
        });
        if (!Array.isArray(res.data?.elements)) throw new Error("unexpected answer");
        const read = readElements(res.data.elements, { lat: at.latitude, lon: at.longitude }, destination.name);
        const { matched, placeName, facts, observations, url } = read;
        return { ...at, matched, placeName, openData: { status: matched ? "found" : "no_match", fetchedAt: now, facts, observations, url } };
    } catch (err) {
        console.error(`[accessibility] open map data unavailable: ${err.message}`);
        return { ...at, matched: false, openData: { status: "unavailable", fetchedAt: now, ...empty } };
    }
};

export default { lookup };
