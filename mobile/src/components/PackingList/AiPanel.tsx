import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {Text, TextInput, TouchableOpacity, View} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {
  MAX_PACKING_HINT,
  PACKING_TRIP_TYPES,
  PackingGenerateInput,
  PackingTripType,
} from '../../api';
import {packingHintError} from '../../lib/packing';
import {colors} from '../../lib/theme';
import DropdownInput from '../DropdownInput';
import FieldError from '../FieldError';
import {styles} from './styles';

interface Props {
  // what the AI said the last time (weather, assumptions)
  aiNotes: string[];
  // the list already has suggestions: the button says "regenerate"
  hasSuggestions: boolean;
  busy: boolean;
  onGenerate: (input: PackingGenerateInput) => void;
}

// Ask the AI what to pack: it looks at the destination, the dates, the days and the planned activities of the trip
// (and the kind of trip and a note when the person gives them). Nothing is changed before the answer is checked.
export default function AiPanel({aiNotes, hasSuggestions, busy, onGenerate}: Props) {
  const {t} = useTranslation();
  const [tripType, setTripType] = useState<PackingTripType | ''>('');
  const [typeOpen, setTypeOpen] = useState(false);
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);
  const hintError = touched ? packingHintError(notes) : null;
  const typeLabel = (type: PackingTripType) => t(`trips.packing.ai.types.${type}`);
  const anyType = t('trips.packing.ai.anyType');

  const submit = () => {
    setTouched(true);
    if (packingHintError(notes) || busy) {
      return;
    }
    onGenerate({
      ...(tripType && {tripType}),
      ...(notes.trim() && {notes: notes.trim()}),
    });
  };

  return (
    <View style={styles.ai} accessibilityLabel={t('trips.packing.ai.title')}>
      <View style={styles.head}>
        <Ionicons name="sparkles-outline" size={16} color={colors.primaryDark} />
        <Text style={styles.title}>{t('trips.packing.ai.title')}</Text>
      </View>
      <Text style={styles.hint}>{t('trips.packing.ai.hint')}</Text>

      <Text style={styles.label}>{t('trips.packing.ai.tripType')}</Text>
      <DropdownInput
        icon="compass-outline"
        value={tripType ? typeLabel(tripType) : anyType}
        placeholder={t('trips.packing.ai.tripType')}
        editable={false}
        open={typeOpen}
        options={[anyType, ...PACKING_TRIP_TYPES.map(typeLabel)]}
        onToggle={() => setTypeOpen(open => !open)}
        onPick={label => {
          setTripType(PACKING_TRIP_TYPES.find(type => typeLabel(type) === label) ?? '');
          setTypeOpen(false);
        }}
      />

      <Text style={styles.label}>{t('trips.packing.ai.notes')}</Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        accessibilityLabel={t('trips.packing.ai.notes')}
        placeholder={t('trips.packing.ai.notesPlaceholder')}
        maxLength={MAX_PACKING_HINT + 20}
        style={[styles.input, !!hintError && styles.invalid]}
      />
      <FieldError message={hintError ? t(hintError, {max: MAX_PACKING_HINT}) : false} />

      <Text style={styles.hint}>{t('trips.packing.ai.weather')}</Text>
      <View style={styles.actions}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t(
            busy
              ? 'trips.packing.ai.loading'
              : hasSuggestions
              ? 'trips.packing.ai.regenerate'
              : 'trips.packing.ai.generate',
          )}
          disabled={busy}
          style={[styles.button, busy && styles.disabled]}
          onPress={submit}>
          <Text style={styles.buttonText}>
            {t(
              busy
                ? 'trips.packing.ai.loading'
                : hasSuggestions
                ? 'trips.packing.ai.regenerate'
                : 'trips.packing.ai.generate',
            )}
          </Text>
        </TouchableOpacity>
      </View>

      {aiNotes.length > 0 && (
        <View testID="packing-ai-notes">
          <Text style={styles.subtitle}>{t('trips.packing.ai.notesTitle')}</Text>
          {aiNotes.map((note, index) => (
            <Text key={index} style={styles.hint}>
              {`• ${note}`}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}
