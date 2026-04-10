import { Link } from 'react-router-dom'

export default function ServicesSelect() {
  return (
    <div className="services-hub__shell">
    <div className="section__inner services-hub__select">
      <div className="services-hub__panel">
        <div className="services-hub__grid">
          <div className="services-hub__column">
            <h2 className="services-hub__boxTitle">Consultation service</h2>
            <div className="card services-hub__cardBox">
              <p className="card__text">
                Get agronomy guidance for your season: soil testing interpretation, crop
                planning, fertilizer schedules, and practical advice you can follow in the
                field.
              </p>
              <div className="services-hub__cardCta">
                <Link to="/services/consultation" className="btn btn--gold btn--lg">
                  Continue
                </Link>
              </div>
            </div>
          </div>

          <div className="services-hub__column">
            <h2 className="services-hub__boxTitle">Machinery rental service</h2>
            <div className="card services-hub__cardBox">
              <p className="card__text">
                Rent field equipment when you need it and coordinate for your work window.
                We will connect you with availability and help organize delivery for
                machinery-assisted operations.
              </p>
              <div className="services-hub__cardCta">
                <Link to="/services/machinery" className="btn btn--gold btn--lg">
                  Continue
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="services-hub__requestsRow services-hub__requestsRow--split">
          <Link to="/services/my-consultation-requests" className="services-request__requestsLink">
            <span className="services-request__requestsIconWrap" aria-hidden>
              <svg
                className="services-request__requestsIcon"
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M9 12h6M9 16h6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
              </svg>
            </span>
            <span>My consultation requests</span>
            <span className="services-request__requestsChevron" aria-hidden>
              →
            </span>
          </Link>
          <Link to="/services/my-machinery-rentals" className="services-request__requestsLink">
            <span className="services-request__requestsIconWrap" aria-hidden>
              <svg
                className="services-request__requestsIcon"
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M4 16h2l1-4h10l1 4h2v2H4v-2z"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                <circle cx={8} cy={20} r={1.5} stroke="currentColor" strokeWidth={2} />
                <circle cx={16} cy={20} r={1.5} stroke="currentColor" strokeWidth={2} />
              </svg>
            </span>
            <span>My machinery rentals</span>
            <span className="services-request__requestsChevron" aria-hidden>
              →
            </span>
          </Link>
        </div>
      </div>
    </div>
    </div>
  )
}

