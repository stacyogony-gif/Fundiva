const STYLE = { unverified: "secondary", pending: "warning", verified: "success", rejected: "danger" };
const LABEL = { unverified: "Not verified", pending: "Pending review", verified: "Verified", rejected: "Rejected" };

export default function StatusBadge({ status }) {
  return <span className={`badge text-bg-${STYLE[status]}`}>{LABEL[status]}</span>;
}
