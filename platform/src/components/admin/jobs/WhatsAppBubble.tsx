// A channel post as WhatsApp shows it: a chat bubble, *bold* in bold, links in blue.
// Used after publishing one job and for Bulk post's "Today's channel post".
export function WhatsAppBubble({ text }: { text: string }) {
  return (
    <div className="wa-screen">
      <div className="wa-bubble">
        {text.split("\n").map((line, i) => (
          <span key={i} className="wa-line">
            {line.split(/(\*[^*\n]+\*|https?:\/\/\S+)/g).map((part, j) =>
              part.startsWith("*") && part.endsWith("*") && part.length > 2 ? (
                <b key={j}>{part.slice(1, -1)}</b>
              ) : /^https?:\/\//.test(part) ? (
                <span key={j} className="wa-link">
                  {part}
                </span>
              ) : (
                part
              ),
            )}
            {line === "" && " "}
          </span>
        ))}
      </div>
    </div>
  );
}
