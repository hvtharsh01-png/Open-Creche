import { Act } from './forms';

/** a message between a funder and an NGO, or from the State to both; it arrives as a notification */
export function Message({ to, choiceId, connId, label = 'Message' }: { to?: string; choiceId?: string; connId?: string; label?: string }) {
  return <Act label={label} action="message.send" variant="ghost" fixed={{ to, choiceId, connId }} fields={[{ key: 'text', label: 'Message', type: 'area', required: true }]} note="It arrives in the other side’s notifications." done="Message sent" />;
}
