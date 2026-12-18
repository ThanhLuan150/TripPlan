import {Link} from 'react-router-dom';
import {routes} from '@/app/routes';
import type {CommentMention} from '../types';

// The text of a comment with its valid @mentions (COMMUNITY-009) highlighted and linked to the profile.
// Only the names the server confirmed (comment.mentions) are links: any other "@word" stays plain text.
export default function CommentText({content, mentions = []}: {content: string; mentions?: CommentMention[]}) {
  if (mentions.length === 0) {
    return <>{content}</>;
  }
  const byName = new Map(mentions.map(mention => [mention.username.toLowerCase(), mention]));
  const parts = content.split(/(@[a-z0-9][a-z0-9._-]{2,29})/gi);
  return (
    <>
      {parts.map((part, index) => {
        // "@lan_anh." names lan_anh: a trailing "." or "-" is punctuation (same rule as the server)
        const name = part.startsWith('@') ? part.replace(/[.-]+$/, '') : '';
        const mention = name ? byName.get(name.slice(1).toLowerCase()) : undefined;
        return mention ? (
          <span key={index}>
            <Link to={routes.UserProfile(mention.id)} className="font-semibold text-brand-700 hover:underline">
              {name}
            </Link>
            {part.slice(name.length)}
          </span>
        ) : (
          part
        );
      })}
    </>
  );
}
