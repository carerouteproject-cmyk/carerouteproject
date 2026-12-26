/**
 * The picture of the privacy section, in the order things happen: the visitor's details go to
 * the site they book with, and that site gives CareRoute and the AI a booking code. Labels
 * travel along the lines one at a time (globals.css). Screen readers get one sentence instead.
 */
import { Icon, type IconName } from "./Icon";

/** What a booking form asks. */
const DETAILS = ["Name", "Phone", "Address"];

/** What keeps the visitor safe, each in a few words. */
const PROMISES: Array<{ icon: IconName; title: string; text: string }> = [
  { icon: "shield", title: "Nothing without your yes", text: "You confirm every booking yourself, on that site's own page." },
  { icon: "link", title: "It asks before it contacts", text: "You see what CareRoute will ask each site, and you can say no." },
  { icon: "document", title: "Signed bookings", text: "CareRoute checks each site's signature before it shows “Verified”." },
  { icon: "heart", title: "What the AI reads", text: "What you write in the chat goes to an AI provider. We store no chats. Type your name, phone and address only in the booking window." },
];

/** How long each label travels, in seconds: three details, then the code, then again. */
const TURN = 2;

/** One line, with the labels that travel along it, each in its turn. */
function Lane({ labels, first }: { labels: string[]; first: number }) {
  return (
    <div className="lane">
      {labels.map((label, index) => (
        <span key={label} style={{ animationDelay: `${(first + index) * TURN}s` }}>
          {label}
        </span>
      ))}
    </div>
  );
}

export function DataPaths() {
  return (
    <>
      <p className="visually-hidden">
        What you type in the booking window, such as your name, phone and address, goes only to the site you book with. CareRoute and the AI get the booking code and the time.
      </p>
      <div className="paths" aria-hidden="true" data-reveal="up">
        <div className="path-card path-you">
          <strong>You type in its window</strong>
          {DETAILS.map((detail) => (
            <div key={detail} className="path-field">
              {detail}
              <i />
            </div>
          ))}
        </div>
        <Lane labels={DETAILS} first={0} />
        <div className="path-card path-end">
          <Icon name="clinic" boxed />
          <strong>The site you book with</strong>
          <p>Uses your details to make the booking.</p>
        </div>
        <Lane labels={["Booking code"]} first={DETAILS.length} />
        <div className="path-card path-end">
          <Icon name="shield" boxed />
          <strong>CareRoute and the AI</strong>
          <p>Get the code and the time, not what you typed there.</p>
        </div>
      </div>
      <ul className="promises">
        {PROMISES.map(({ icon, title, text }) => (
          <li key={title} data-reveal="up">
            <Icon name={icon} />
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </>
  );
}
