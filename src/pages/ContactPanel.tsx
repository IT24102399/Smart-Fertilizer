type ContactPanelProps = {
  headingId: string
}

export function ContactPanel({ headingId }: ContactPanelProps) {
  return (
    <section className="seller-contact-section" aria-labelledby={headingId}>
      <div className="section__inner contact">
        <div>
          <h2 id={headingId} className="section__title">
            Contact
          </h2>
          <p className="section__intro section__intro--left">
            For partnerships, bulk paddy inputs, or rice agronomy questions in Sri Lanka, reach out. We
            respond within two business days.
          </p>
        </div>
        <address className="contact__details">
          <p>
            <strong>GoviSmart</strong>
          </p>
          <p>
            Email:{' '}
            <a href="mailto:hello@smartfertilizer.example">hello@smartfertilizer.example</a>
          </p>
          <p>Colombo &amp; regional field offices — Sri Lanka</p>
        </address>
      </div>
    </section>
  )
}
