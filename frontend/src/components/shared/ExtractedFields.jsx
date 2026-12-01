/** The fields the AI read from a document, as a definition list. */
import { formatDate } from '../../utils/format';

const LABELS = {
  docType: 'Document type',
  vehicleNumber: 'Vehicle number',
  ownerName: 'Owner / insured name',
  registrationDate: 'Registration date',
  validFrom: 'Valid from',
  validTill: 'Valid till',
  policyNumber: 'Policy / certificate no.',
};
const DATE_FIELDS = ['registrationDate', 'validFrom', 'validTill'];

export default function ExtractedFields({ fields }) {
  const entries = Object.keys(LABELS).filter((k) => fields && k in fields);
  if (!entries.length) return <p className="text-sm text-slate-500">The AI could not read any fields from this document.</p>;
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
      {entries.map((key) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs text-slate-500">{LABELS[key]}</dt>
          <dd className="truncate font-medium text-slate-800">{fields[key] ? (DATE_FIELDS.includes(key) ? formatDate(fields[key]) : fields[key]) : <span className="font-normal text-slate-400">Not found</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
