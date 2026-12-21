import Image from "next/image";
import Link from "next/link";
import { type Article, articleBySourceKey, articles, readingTime } from "@/data/articles";
import { croContent } from "@/data/cro";
import nutraxinRegister from "@/data/nutraxin-product-register.json";
import { oncologyContent } from "@/data/oncology";
import type { CorporatePage, NarrativeSection } from "@/data/pages";
import { company, leadership, partnerJourney, partnerTypes, productCategories, regulatorySections, servicePillars, sourcingPillars, technologyMaturity } from "@/data/site";
import { ContactExperience } from "./contact-experience";
import { CookieSettingsButton } from "./cookie-controls";
import { IntelligencePricing } from "./intelligence-pricing";
import { NutraxinKnowMore } from "./nutraxin-know-more";
import { NutraxinOrderAccess } from "./nutraxin-order-access";
import { Breadcrumbs, FinalCta, Notice, PageHero, SectionHeading, StatusNotice } from "./ui";

export interface Leader {
  readonly slug: string;
  readonly displayName: string;
  readonly title: string;
  readonly schemaTitle: string;
  readonly governance: string;
  readonly initials: string;
  readonly image: string | null;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly imageAlt: string | null;
  readonly companiesHouseUrl: string | null;
  readonly sameAs: readonly string[];
  readonly summary: string;
  readonly biography: readonly string[];
  readonly expertise: readonly string[];
}

const leaders = leadership as unknown as readonly Leader[];
export type NutraxinProduct = (typeof nutraxinRegister.products)[number];

function ResponsiveImage({ src, alt, priority = false, className = "" }: { readonly src: string; readonly alt: string; readonly priority?: boolean; readonly className?: string }) {
  return <Image className={className} src={src} alt={alt} fill sizes="(max-width: 760px) 100vw, (max-width: 1200px) 50vw, 720px" priority={priority} />;
}

function ArticleCard({ article, featured = false }: { readonly article: Article; readonly featured?: boolean }) {
  return (
    <article className={`article-card${featured ? " article-card-featured" : ""}`}>
      <Link className="article-card-media" href={`/news-insights/${article.slug}/`} aria-label={`Read ${article.title}`}>
        <ResponsiveImage src={article.heroImage} alt="" />
      </Link>
      <div className="article-card-copy">
        <span className="eyebrow">{article.category}</span>
        <h3><Link href={`/news-insights/${article.slug}/`}>{article.title}</Link></h3>
        <p>{article.summary}</p>
        <div className="article-meta"><span>{article.author}</span><span>{readingTime(article)} min read</span></div>
      </div>
    </article>
  );
}

function LeaderPortrait({ person, priority = false }: { readonly person: Leader; readonly priority?: boolean }) {
  if (!person.image) return <div className="portrait-placeholder" role="img" aria-label={`Approved portrait pending for ${person.displayName}`}><strong>{person.initials}</strong><span>Approved portrait pending</span></div>;
  return <ResponsiveImage src={person.image} alt={person.imageAlt ?? person.displayName} priority={priority} />;
}

function LeaderCard({ person }: { readonly person: Leader }) {
  return (
    <Link className="leader-card" href={`/leadership/${person.slug}/`}>
      <div className="leader-media"><LeaderPortrait person={person} /></div>
      <div className="leader-copy"><span className="leader-governance">{person.governance}</span><h3>{person.displayName}</h3><p className="leader-title">{person.title}</p><p>{person.summary}</p><strong>View verified profile </strong></div>
    </Link>
  );
}

function HomePage() {
  const roadmap = ["WDA(H) application readiness", "Product-specific PLPI assessment", "QMS and SOP governance", "GDP and vendor oversight", "Pharmacovigilance and recall readiness", "Batch and document integrity", "Commercial release only after applicable authorisation"];
  return (
    <>
      <section className="home-hero">
        <Image className="home-hero-media" src="/assets/media/home/supply-network-hero.avif" alt="" fill priority fetchPriority="high" sizes="100vw" unoptimized />
        <div className="home-hero-overlay" aria-hidden="true" />
        <div className="shell home-hero-content">
          <span className="eyebrow">UK pharmaceutical company</span>
          <h1>Building a more resilient pharmaceutical supply network.</h1>
          <p>NovaPharm connects regulatory intelligence, diversified sourcing, quality-led distribution planning and digital infrastructure to improve responsible access to oncology, specialty and licensed medicines.</p>
          <div className="action-row"><Link className="button button-primary" href="/about/">Explore NovaPharm </Link><Link className="button button-ghost" href="/partner-with-us/">Partner with us</Link></div>
          <p className="hero-status">Active corporate and commercial development · Regulated wholesale supply not commenced · B2B only</p>
        </div>
      </section>
      <section className="trust-strip" aria-label="NovaPharm positioning"><div className="shell">{["UK pharmaceutical company", "Compliance-first model", "Qualified B2B partnerships", "Evidence-led sourcing", "Technology-enabled control"].map((item) => <span key={item}>{item}</span>)}</div></section>
      <section className="section sourcing-section"><div className="shell sourcing-layout"><div><SectionHeading kicker="Three-pillar sourcing" title="Three routes. One governed supply strategy." intro="The proposed model diversifies regulatory, geographic and supplier dependencies without lowering the evidence required for each product." /><div className="sourcing-grid">{sourcingPillars.map((pillar) => <article key={pillar.number}><span className="step-number">{pillar.number}</span><small>{pillar.status}</small><h3>{pillar.title}</h3><p>{pillar.text}</p></article>)}</div></div><div className="convergence-panel" role="img" aria-label="Qualified routes converge on one governed portfolio"><div className="convergence-core"><strong>Governed portfolio decision</strong><span>Qualified evidence only</span></div>{sourcingPillars.map((pillar) => <div className="convergence-route" key={pillar.number}><i aria-hidden="true" /><span>{pillar.title}</span></div>)}<div className="convergence-outcomes"><span>Resilience</span><span>Quality</span><span>Availability</span><span>Cost discipline</span></div></div></div></section>
      <section className="dark-band"><div className="shell dark-band-grid"><div><span className="eyebrow">Oncology & specialty focus</span><h2>Specialised categories require specialised operating discipline.</h2><p>Portfolio priorities where source, formulation, demand, storage, documentation and continuity need closer scrutiny.</p><Link className="text-link-light" href="/oncology/">Explore the oncology continuity model </Link></div><div className="signal-list">{["Oral oncology formulation planning", "Liquid formulation evidence", "Specialty and hard-to-source categories", "Product-specific readiness", "Condition governance where applicable"].map((item) => <span key={item}>{item}</span>)}</div></div></section>
      <section className="section regulatory-roadmap"><div className="shell"><div className="roadmap-header"><SectionHeading kicker="Regulatory foundation" title="No regulated supply before the required permissions." intro="The pathway connects authorisation, quality systems and product-specific responsibilities before commercial release." /><StatusNotice /></div><ol className="roadmap-track">{roadmap.map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item}</strong></li>)}</ol></div></section>
      <section className="batch-integrity"><Image src="/assets/media/stories/regulatory-batch-integrity.jpg" alt="Controlled pharmaceutical packaging and traceability records" fill sizes="100vw" /><div className="batch-overlay" aria-hidden="true" /><div className="shell"><span className="eyebrow">Batch integrity</span><h2>Evidence should travel with every governed product and transaction.</h2><p>Identity, custody, condition, documentation and accountable decisions remain connected from source to qualified buyer.</p></div></section>
      <section className="section"><div className="shell editorial-split"><div className="editorial-number">01 / Operations</div><div><span className="eyebrow">Logistics & distribution</span><h2>A contracted third-party model governed as an outsourced pharmaceutical activity.</h2><p>Owner-attested logistics and warehousing arrangements with Polar Speed are being incorporated into NovaPharm's operating model. The relationship does not transfer Polar Speed's authorisations or certificates to NovaPharm, and regulated use remains subject to NovaPharm authorisation, verified scope, quality controls and technical onboarding.</p><Link className="button button-light" href="/services/#logistics">Explore logistics planning</Link></div></div></section>
      <section className="section section-soft"><div className="shell"><SectionHeading kicker="Technology maturity" title="Live, in development and planned are different states." intro="The digital architecture makes capability status explicit rather than presenting a roadmap as an operating result." /><div className="maturity-grid">{Object.entries(technologyMaturity).map(([stage, items]) => <article key={stage}><span className={`maturity-label maturity-${stage}`}>{stage.replaceAll("_", " ")}</span><h3>{items[0]?.[0]}</h3><p>{items[0]?.[1]}</p></article>)}</div><Link className="text-link" href="/technology/">Review the complete maturity model </Link></div></section>
      <section className="section partner-preview"><div className="shell"><SectionHeading kicker="Partner ecosystem" title="Designed for qualified pharmaceutical collaboration." intro="Every route begins with strategic fit, evidence and due diligence rather than unsupported association." /><div className="partner-preview-grid">{partnerTypes.slice(0, 8).map((type, index) => <div key={type} className={index < 2 ? "partner-preview-wide" : ""}><span>{String(index + 1).padStart(2, "0")}</span><strong>{type}</strong></div>)}</div><div className="action-row"><Link className="button button-primary" href="/partner-with-us/">Explore partnerships</Link><Link className="button button-light" href="/contact/">Submit an opportunity</Link></div></div></section>
      <section className="section section-soft"><div className="shell"><SectionHeading kicker="Featured insights" title="Original analysis for regulated pharmaceutical operators." intro="Educational perspectives on quality, sourcing, oncology, PLPI and traceability." /><div className="article-grid">{articles.slice(0, 3).map((article, index) => <ArticleCard article={article} featured={index === 0} key={article.slug} />)}</div><Link className="text-link" href="/news-insights/">View all Insights </Link></div></section>
      <section className="section"><div className="shell"><SectionHeading kicker="Leadership" title="Accountable direction and specialist scrutiny." intro="Verified governance status and conservative professional profiles." /><div className="leader-grid leader-grid-home">{leaders.slice(0, 3).map((person) => <LeaderCard person={person} key={person.slug} />)}</div></div></section>
      <FinalCta />
    </>
  );
}

function NarrativePage({ page }: { readonly page: CorporatePage }) {
  return <><PageHero eyebrow={page.slug === "about/company" ? "Company" : page.slug === "about/governance" ? "Governance" : page.slug === "investor-information" ? "Investor information" : page.slug === "careers" ? "Careers" : page.slug === "capabilities" ? "Capabilities" : "About NovaPharm"} title={page.heroTitle} intro={page.intro} image={page.heroImage} alt={page.heroAlt} />{page.sections?.map((section, index) => <NarrativeBlock section={section} index={index} key={section.title} />)}
    {page.slug === "about/governance" ? <section className="section" aria-labelledby="company-confirmed-appointments"><div className="shell"><h2 id="company-confirmed-appointments">Board appointments confirmed by NovaPharm</h2>{leaders.filter((person) => person.governance === "Statutory Director" && !person.companiesHouseUrl).map((person) => <p key={person.slug}><Link href={`/leadership/${person.slug}/`}>{person.displayName}</Link> — {person.title} <span>({person.governance})</span></p>)}</div></section> : null}
    {page.slug === "about/company" ? <section className="section" aria-label="Corporate identity references" data-company-identity-links><div className="shell"><dl><div><dt>Headquarters</dt><dd>United Kingdom</dd></div><div><dt>Industry</dt><dd>Pharmaceuticals and Healthcare</dd></div><div><dt>Divisions</dt><dd><a href="/technology/">NovaPharm Intelligence</a> · <a href="/distribution/">NovaPharm Distribution</a></dd></div><div><dt>Executive leadership</dt><dd>Vishal Chakravarty — CEO; Prabhakar Vitthal Lahare — COO; Dr Girish Shantilal Achliya — CSO; Dr Helly Panchal — CFO{leaders.filter((person) => !person.companiesHouseUrl).map((person) => <span key={person.slug}>; <Link href={`/leadership/${person.slug}/`}>{person.displayName}</Link> — {person.title}</span>)}</dd></div><div><dt>Customer support</dt><dd><a href="mailto:support@novapharmhealthcare.com">support@novapharmhealthcare.com</a></dd></div></dl><p className="source-note">Founders: <a href="/leadership/vishal-chakravarty/">Vishal Chakravarty</a> and <a href="/leadership/prabhakar-lahare/">Prabhakar Vitthal Lahare</a>. Business telephone: <a href="tel:+447352036605">{company.publicTelephone}</a>. Business enquiries: <a href={`mailto:${company.publicEnquiriesEmail}`}>{company.publicEnquiriesEmail}</a>. Non-clinical enquiries only.</p><p className="source-note" data-board-directors>Directors listed at Companies House: <a href="/leadership/vishal-chakravarty/">Vishal Chakravarty</a>, <a href="/leadership/prabhakar-lahare/">Prabhakar Vitthal Lahare</a>, <a href="/leadership/girish-achliya/">Dr Girish Shantilal Achliya</a>, and <a href="/leadership/helly-panchal/">Dr Helly Panchal</a>. Individual founder and director roles are separately documented in the leadership profiles.</p><p className="source-note">Verify NovaPharm's UK identity through <a href={company.companiesHouseUrl}>Companies House</a>, its <a href="https://www.linkedin.com/company/novapharm-healthcare/">official LinkedIn profile</a>, and its <a href="https://www.wikidata.org/wiki/Q137660644">community-maintained Wikidata record</a>. Company incorporation does not itself authorise regulated pharmaceutical wholesale supply.</p></div></section> : null}<FinalCta title={page.slug === "careers" ? "Bring specialist judgement to a controlled growth programme." : undefined} /></>;
}

function NarrativeBlock({ section, index }: { readonly section: NarrativeSection; readonly index: number }) {
  return <section className={`section${index % 2 ? " section-soft" : ""}`}><div className="shell narrative-grid"><div><span className="editorial-number">{String(index + 1).padStart(2, "0")}</span>{section.kicker ? <span className="eyebrow">{section.kicker}</span> : null}<h2>{section.title}</h2></div><div className="prose">{section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}{section.bullets ? <ul className="check-list">{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul> : null}{section.source ? <a className="text-link" href={section.source.href}>{section.source.label} </a> : null}</div></div></section>;
}

function LeadershipPage() {
  return <><PageHero eyebrow="Leadership" title="Leadership with verified governance boundaries." intro="Public profiles distinguish Companies House facts, owner-approved executive responsibilities and regulated appointments." image="/assets/media/modules/governance-quality-oversight.jpg" alt="Professional leadership and governance review" /><section className="section"><div className="shell"><div className="leader-grid">{leaders.map((person) => <LeaderCard person={person} key={person.slug} />)}</div><p className="source-note">Board appointments are sourced to Companies House or identified as confirmed by NovaPharm. Executive titles follow NovaPharm's approved leadership records. Regulated appointment documentation remains separately controlled, and no generated portrait is presented as a real person.</p></div></section><FinalCta /></>;
}

export function PersonPage({ person }: { readonly person: Leader }) {
  return <><section className="profile-hero"><div className="profile-media"><LeaderPortrait person={person} priority /></div><div className="shell profile-copy"><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Leadership", href: "/leadership/" }, { label: person.displayName }]} /><span className="eyebrow">{person.title}</span><h1>{person.displayName}</h1><p>{person.summary}</p><span className="governance-badge">{person.governance}</span></div></section><section className="section"><div className="shell profile-detail"><div className="prose profile-biography"><h2>Profile</h2>{person.biography.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}</div><aside><span className="eyebrow">Areas of focus</span><ul>{person.expertise.map((item) => <li key={item}>{item}</li>)}</ul>{person.companiesHouseUrl ? <a className="text-link" href={person.companiesHouseUrl}>Companies House appointment </a> : <p className="source-note">No statutory directorship is attributed to this profile. Executive and regulated responsibilities remain separate governance fields.</p>}</aside></div></section><FinalCta title={`Discuss a qualified opportunity with NovaPharm's ${person.title.toLowerCase()}.`} /></>;
}

function ServicesPage() {
  return <><PageHero eyebrow="Services" title="Connected services for regulated-market preparation." intro="A B2B model spanning product assessment, sourcing, quality, logistics, market access and controlled digital operations." image="/assets/media/modules/services-connected-execution.jpg" alt="Pharmaceutical specialists coordinating a controlled programme" /><section className="section"><div className="shell"><SectionHeading kicker="Service architecture" title="Solve the operating problem, then define the controlled route." intro="Each service states its audience, approach, expected value and current capability boundary." /><div className="service-grid">{servicePillars.map((service, index) => <article id={service.slug} key={service.slug}><div className="service-index">{String(index + 1).padStart(2, "0")}</div><span className="eyebrow">{service.audience}</span><h2>{service.title}</h2><dl><div><dt>Problem</dt><dd>{service.problem}</dd></div><div><dt>Approach</dt><dd>{service.approach}</dd></div><div><dt>Value</dt><dd>{service.value}</dd></div></dl><p className="caveat">{service.caveat}</p><a className="text-link" href={`/contact/?enquiry=${encodeURIComponent(service.cta)}`}>{service.cta} </a></article>)}</div></div></section><section className="media-story"><div className="media-story-media"><ResponsiveImage src="/assets/media/stories/services-launch-readiness.jpg" alt="Specialists reviewing pharmaceutical launch-readiness evidence" /></div><div className="media-story-copy"><span className="eyebrow">Launch readiness</span><h2>Quality, regulatory, commercial and operational evidence must agree.</h2><p>A product opportunity progresses only when required permissions, partner responsibilities, documentation and operating controls support the same conclusion.</p></div></section><FinalCta /></>;
}

function RegulatoryPage() {
  const roadmap = [...regulatorySections.slice(0, 6).map(([title]) => title), "Commercial release only after applicable authorisation"];
  return <><PageHero eyebrow="Regulatory" title="No regulated supply before the required permissions." intro="The roadmap connects authorisation, product status, quality systems, vendor oversight and post-market responsibilities before commercial release." image="/assets/media/modules/regulatory-dossier-control.jpg" alt="Specialist reviewing a pharmaceutical regulatory dossier" /><section className="section regulatory-roadmap"><div className="shell"><div className="roadmap-header"><SectionHeading kicker="Regulatory foundation" title="A staged pathway with explicit stop points." intro="Sequence matters: a commercial opportunity cannot bypass missing authority, evidence or accountable ownership." /><StatusNotice /></div><ol className="roadmap-track">{roadmap.map((item, index) => <li key={item}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item}</strong></li>)}</ol></div></section><section className="section section-soft"><div className="shell regulatory-grid">{regulatorySections.map(([title, text], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><h2>{title}</h2><p>{text}</p></article>)}</div></section><section className="media-story media-story-reverse"><div className="media-story-media"><ResponsiveImage src="/assets/media/stories/regulatory-batch-integrity.jpg" alt="Controlled pharmaceutical packs linked to batch and document evidence" /></div><div className="media-story-copy"><span className="eyebrow">Batch and document integrity</span><h2>Approval status must remain visible in ordinary work.</h2><p>Product, supplier, customer, batch, document, exception and release records should use common identifiers and accountable review states.</p></div></section><FinalCta title="Discuss a product-specific regulatory pathway." /></>;
}

function CroPage() {
  return <><PageHero eyebrow="Clinical Research & CRO Support" title={croContent.title} intro={croContent.proposition} image="/assets/media/cro/cro-delivery-architecture-1600.jpg" alt="Clinical-development programme architecture under specialist review" /><section className="section"><div className="shell evidence-boundary"><div><SectionHeading kicker="Operating boundary" title="Focused orchestration, not an unsupported full-service claim." intro={croContent.introduction} /><p>{croContent.status}</p></div><div className="signal-list">{croContent.audiences.map(([audience, description]) => <span key={audience}><span><strong>{audience}</strong><small>{description}</small></span></span>)}</div></div></section><section className="section section-soft"><div className="shell"><SectionHeading kicker="Delivery lanes" title="Connect programme questions to controlled evidence." /><div className="lane-grid">{croContent.deliveryLanes.map((lane, index) => <article key={lane.key}><span>{String(index + 1).padStart(2, "0")}</span><h3>{lane.label}</h3><p>{lane.summary}</p><ul>{lane.items.map((item) => <li key={item}>{item}</li>)}</ul></article>)}</div></div></section><section className="section"><div className="shell"><SectionHeading kicker="Operating sequence" title="Responsibilities before activity." /><ol className="process-grid">{croContent.operatingSteps.map(([number, title, text]) => <li key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></li>)}</ol></div></section><section className="media-story"><div className="media-story-media"><ResponsiveImage src="/assets/media/cro/cro-evidence-architecture-1600.jpg" alt="Controlled clinical-development evidence and decision pathway" /></div><div className="media-story-copy"><span className="eyebrow">Quality by design</span><h2>Every material activity needs an accountable owner.</h2><div className="mini-grid">{croContent.qualityPrinciples.map(([title, text]) => <div key={title}><strong>{title}</strong><p>{text}</p></div>)}</div></div></section><section className="section section-dark"><div className="shell"><SectionHeading kicker="Decision support" title="Know when another model is the better fit." intro="NovaPharm's scope is defined by evidence, not ambition." /><div className="decision-grid">{croContent.decisionOptions.map((item) => <article key={item.title}><span>{item.signal}</span><h3>{item.title}</h3><p>{item.output}</p></article>)}</div></div></section><FaqSection items={croContent.faqs} /><FinalCta title="Discuss a non-confidential clinical-development programme." /></>;
}

function OncologyPage() {
  return <><PageHero eyebrow={oncologyContent.scope.eyebrow} title={oncologyContent.scope.title} intro={oncologyContent.scope.lead} image="/assets/media/products/oncology-vial-handling.jpg" alt="Gloved laboratory professional handling an unbranded vial" /><section className="section"><div className="shell"><StatusNotice /><p className="scope-boundary">{oncologyContent.scope.boundary}</p><div className="principle-grid">{oncologyContent.principles.map(([title, text], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><h2>{title}</h2><p>{text}</p></article>)}</div></div></section><section className="section section-dark"><div className="shell"><SectionHeading kicker="Continuity model" title="Six connected evidence axes." /><div className="axis-grid">{oncologyContent.continuityAxes.map(([title, text]) => <div key={title}><strong>{title}</strong><span>{text}</span></div>)}</div></div></section><section className="section"><div className="shell"><SectionHeading kicker="Formulation pathways" title="The presentation changes the evidence question." /><div className="formulation-grid">{oncologyContent.formulations.map((item) => <article key={item.id}><span className="eyebrow">{item.label}</span><h2>{item.title}</h2><p>{item.text}</p><ul>{item.evidence.map((evidence) => <li key={evidence}>{evidence}</li>)}</ul></article>)}</div></div></section><section className="section section-soft"><div className="shell"><SectionHeading kicker="Readiness matrix" title="Evidence required and stop conditions." />{/* biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to scroll the wide table. */}<section className="table-scroll" tabIndex={0} aria-label="Scrollable oncology readiness matrix"><table><thead><tr><th>Dimension</th><th>Question</th><th>Required evidence</th><th>Stop condition</th></tr></thead><tbody>{oncologyContent.readiness.map((row) => <tr key={row.dimension}><th>{row.dimension}</th><td>{row.question}</td><td>{row.required}</td><td>{row.stop}</td></tr>)}</tbody></table></section></div></section><FaqSection items={oncologyContent.faqs} /><FinalCta title="Discuss a non-confidential oncology or specialist-medicine opportunity." /></>;
}

function ProductsPage() {
  return <><PageHero eyebrow="Products" title="A portfolio is a set of governed decisions, not a catalogue of promises." intro="Strategic categories are subject to product rights, evidence, authorisation, qualified supply and confirmed availability." image="/assets/media/modules/product-portfolio-evidence.jpg" alt="Pharmaceutical portfolio evidence under professional review" /><section id="food-supplement-portfolio-review" className="section portfolio-priority"><div className="shell portfolio-priority-grid"><div className="portfolio-priority-copy"><span className="eyebrow">Nutraxin UK catalogue reference</span><h2>Food Supplement Portfolio Review</h2><p>Nineteen owner-supplied catalogue records are presented for qualified B2B portfolio evaluation, with approved pack imagery and source-transcribed composition information. The review does not state current UK availability, price, stock, permitted claims or medicinal status.</p><ul className="portfolio-priority-facts" aria-label="Portfolio review facts"><li><strong>19</strong> catalogue references</li><li><strong>Food supplements</strong> public classification</li><li><strong>7 August 2026</strong> last reviewed</li></ul><div className="action-row"><Link className="button button-primary" href="/products/nutraxin/">Review the food supplement portfolio</Link><Link className="button button-light" href="/contact/?enquiry=Product%20opportunity">Discuss a distribution opportunity</Link></div><p className="portfolio-priority-links"><Link href="/regulatory-services/">Regulatory context</Link><Link href="/partner-with-us/">Partnership pathway</Link></p></div><div className="portfolio-priority-media"><Image src="/assets/media/products/nutraxin/vitamin-d3-120-tablets-800.webp" alt="Nutraxin Vitamin D3 box and 120-tablet bottle shown as an owner-supplied catalogue reference" fill sizes="350px" priority unoptimized /></div></div></section><section className="section"><div className="shell"><StatusNotice /><div className="product-grid">{productCategories.map((category) => <article key={category.title}><div className="product-media"><ResponsiveImage src={`/assets/media/products/${category.imageBase}.jpg`} alt={category.imageAlt} /></div><div className="product-copy"><span className="status-chip">{category.status}</span><h2>{category.title}</h2><p>{category.text}</p></div></article>)}</div></div></section><section className="section section-soft"><div className="shell editorial-split"><div className="editorial-number">Evidence gate</div><div><h2>No image or category implies stock, approval or supply.</h2><p>Photography is representative and commercially licensed. Pictured products, facilities and people are not presented as NovaPharm inventory, premises, employees or current partners.</p><Link className="text-link" href="/regulatory-services/">Review the regulatory model </Link></div></div></section><FinalCta title="Submit a product or portfolio opportunity for qualified assessment." /></>;
}

function NutraxinPage() {
  const products = [...nutraxinRegister.products].sort((a, b) => a.catalogueOrder - b.catalogueOrder);
  const ranges = [...new Set(products.map((product) => product.range))];
  const rangeId = (range: string) => range.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
  const productUrl = (product: NutraxinProduct) => `/products/nutraxin/${product.slug}/`;
  const picture = (product: NutraxinProduct, priority = false) => (
    <span className="nx-picture">
      <Image
        src={`/assets/media/products/nutraxin/${product.imageBase}-800.webp`}
        alt={product.altText}
        width={700}
        height={700}
        sizes="(max-width: 720px) 90vw, (max-width: 1100px) 40vw, 320px"
        priority={priority}
      />
    </span>
  );
  const featured = [
    products.find((product) => product.slug === "vitamin-max-60-tablets"),
    products.find((product) => product.slug === "magnesium-complex-60-tablets"),
    products.find((product) => product.slug === "collagen-gold-30-tablets"),
  ].filter((product): product is NutraxinProduct => Boolean(product));

  return (
    <div className="nx-collection">
      <nav className="nx-local-nav" aria-label="Nutraxin product navigation">
        <div className="nx-wrap">
          <a className="nx-local-title" href="#nx-top">Nutraxin</a>
          <div className="nx-local-links">
            <a href="#nx-featured">Highlights</a>
            <a href="#nx-range-overview">Explore the range</a>
            <a href="#nx-catalogue-notes">Catalogue information</a>
          </div>
        </div>
      </nav>
      <section id="nx-top" className="nx-hero" aria-labelledby="nx-title">
        <div className="nx-wrap nx-hero-inner">
          <p className="nx-eyebrow">NUTRAXIN / PRODUCT COLLECTION</p>
          <h1 id="nx-title">Meet Nutraxin.</h1>
          <p className="nx-hero-subtitle">A closer look at the collection.</p>
          <p className="nx-hero-description">
            Explore 19 product references across six ranges, each presented with its original pack imagery and detailed catalogue information.
          </p>
          <div className="nx-hero-actions">
            <a className="nx-button nx-button-primary" href="#nx-range-overview">Explore the range</a>
            <Link className="nx-button nx-button-quiet" href="/contact/?enquiry=Nutraxin%20portfolio">Discuss the portfolio</Link>
            <Link className="nx-button nx-button-quiet" href="/contact/?enquiry=Pharmacy%20or%20wholesaler%20account">Business ordering access</Link>
          </div>
          <div className="nx-hero-packs">
            {[products[0], products[8], products[13]].map((product, index) => (
              <Link className={`nx-hero-pack nx-hero-pack-${index + 1}`} key={product.id} href={productUrl(product)} aria-label={`View ${product.name}`}>
                {picture(product, index === 0)}
              </Link>
            ))}
          </div>
          <p className="nx-hero-caption">
            Pack imagery is from the owner-supplied catalogue. Products are shown for qualified B2B reference, not as an offer for immediate sale.
          </p>
        </div>
      </section>
      <section id="nx-featured" className="nx-section nx-featured" aria-labelledby="nx-featured-title">
        <div className="nx-wrap">
          <header className="nx-section-heading">
            <p className="nx-eyebrow">SELECTED REFERENCES</p>
            <h2 id="nx-featured-title">Explore the highlights.</h2>
            <p>Individual products, given room to speak for themselves.</p>
          </header>
          <div className="nx-featured-grid">
            {featured.map((product, index) => (
              <Link className={`nx-featured-card nx-featured-${index + 1}`} key={product.id} href={productUrl(product)}>
                <div className="nx-featured-copy">
                  <span>{product.range}</span>
                  <h3>{product.name}</h3>
                  <p>{product.packSize}</p>
                  <strong>Take a closer look</strong>
                </div>
                <div className="nx-featured-image">{picture(product)}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <section className="nx-statement nx-section" aria-labelledby="nx-statement-title">
        <div className="nx-wrap">
          <p className="nx-eyebrow">THE COLLECTION</p>
          <h2 id="nx-statement-title">Every product, up close.</h2>
          <p>Precise product names. Original pack imagery. Straightforward information. A clearer way to explore the range.</p>
        </div>
      </section>
      <section id="nx-range-overview" className="nx-range-intro nx-section" aria-labelledby="nx-range-title">
        <div className="nx-wrap">
          <header className="nx-section-heading">
            <p className="nx-eyebrow">ALL PRODUCT REFERENCES</p>
            <h2 id="nx-range-title">Find your range.</h2>
            <p>Browse by category and review each product&apos;s pack size, format and source-transcribed composition on its dedicated page.</p>
          </header>
          <nav className="nx-range-links" aria-label="Jump to Nutraxin product ranges">
            {ranges.map((range) => (
              <a href={`#nx-${rangeId(range)}`} key={range}>{range}</a>
            ))}
          </nav>
        </div>
      </section>
      {ranges.map((range, rangeIndex) => {
        const rangeProducts = products.filter((product) => product.range === range);
        return (
          <section
            className={`nx-range-section nx-range-section-${rangeIndex + 1}`}
            id={`nx-${rangeId(range)}`}
            aria-labelledby={`nx-range-heading-${rangeIndex + 1}`}
            key={range}
          >
            <div className="nx-wrap">
              <header className="nx-range-heading">
                <div>
                  <p className="nx-range-index">THE RANGE / {String(rangeIndex + 1).padStart(2, "0")}</p>
                  <h2 id={`nx-range-heading-${rangeIndex + 1}`}>{range}</h2>
                </div>
                <span className="nx-range-count">{rangeProducts.length} {rangeProducts.length === 1 ? "reference" : "references"}</span>
              </header>
              <div className="nx-product-grid">
                {rangeProducts.map((product) => (
                  <Link className="nx-product-card" key={product.id} href={productUrl(product)} data-nx-product-slug={product.slug}>
                    <div className="nx-product-visual">{picture(product)}</div>
                    <div className="nx-product-copy">
                      <span className="nx-product-category">{product.range}</span>
                      <h3>{product.name}</h3>
                      <p>{product.packSize} · {product.dosageForm}</p>
                      <span className="nx-link">View product</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        );
      })}
      <section className="nx-section nx-detail" aria-labelledby="nx-detail-title">
        <div className="nx-wrap nx-detail-layout">
          <div>
            <p className="nx-eyebrow">LOOK CLOSER</p>
            <h2 id="nx-detail-title">More than a picture.</h2>
            <p>
              The product detail pages contain sourced composition data, pack sizes and available documentation notes.
              Exact wording, claims and regulatory status are subject to market-specific verification.
            </p>
            <Link href="/contact/?enquiry=Nutraxin%20product%20information" className="nx-link">Discuss product documentation</Link>
          </div>
          <div className="nx-detail-panels">
            <div><span>19</span><p>Owner-supplied product references</p></div>
            <div><span>06</span><p>Distinct catalogue ranges</p></div>
            <div><span>01</span><p>Consistent presentation and evidence standard</p></div>
          </div>
        </div>
      </section>
      <section className="nx-section nx-boundary" id="nx-catalogue-notes" aria-labelledby="nx-notes-title">
        <div className="nx-wrap">
          <p className="nx-eyebrow">CATALOGUE INFORMATION</p>
          <h2 id="nx-notes-title">Clear presentation. Clear status.</h2>
          <p>{nutraxinRegister.controls.warning}</p>
          <p>
            These pages are a qualified B2B catalogue reference, not a consumer store. They do not assert current UK stock,
            pricing, accepted health claims, product authorisation or an offer of regulated supply. Composition is transcribed
            from the owner-supplied source and should be checked against final product labelling.
          </p>
          <div className="nx-boundary-actions">
            <Link href="/contact/?enquiry=Nutraxin%20distribution" className="nx-button nx-button-primary">Discuss a distribution opportunity</Link>
            <Link href="/products/" className="nx-button nx-button-quiet">All products</Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export function NutraxinProductPage({ product }: { readonly product: NutraxinProduct }) {
  const related = nutraxinRegister.products
    .filter((candidate) => candidate.slug !== product.slug && candidate.range === product.range)
    .slice(0, 3);
  return <>
    <section className="nutraxin-product-hero">
      <div className="shell nutraxin-product-hero-grid">
        <div className="nutraxin-product-copy">
          <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Products", href: "/products/" }, { label: "Nutraxin", href: "/products/nutraxin/" }, { label: product.name }]} />
          <span className="eyebrow">{product.range}</span>
          <h1>{product.name}</h1>
          <p>{product.packSize} · {product.dosageForm}</p>
          <p className="product-reference-status">Catalogue reference · B2B evaluation only · Availability not asserted</p>
          <NutraxinKnowMore slug={product.slug} name={product.name} />
          <p className="source-note">External Nutraxin UK product information. Pack details, approved labelling and availability must be confirmed separately.</p>
        </div>
        <div className="nutraxin-product-media">
          <Image src={`/assets/media/products/nutraxin/${product.imageBase}-800.webp`} alt={product.altText} fill priority sizes="(max-width: 760px) 92vw, 48vw" />
        </div>
      </div>
    </section>
    <section className="section nutraxin-order-section"><div className="shell"><NutraxinOrderAccess sku={product.sku} name={product.name} /></div></section>
    <section className="section">
      <div className="shell product-reference-grid">
        <div>
          <span className="eyebrow">Source-transcribed composition</span>
          <h2>Catalogue reference</h2>
          <dl className="product-reference-table">{product.formulation.map((line) => <div key={`${line.name}-${line.amount}`}><dt>{line.name}</dt><dd>{line.amount}</dd></div>)}</dl>
          <p>{product.servingText}. Source catalogue page {product.cataloguePage}.</p>
        </div>
        <Notice label="Evidence boundary" variant="regulatory">This page does not state a permitted health claim, UK regulatory acceptance, price, stock, consumer sale or current supply agreement. Approved labelling and commercial availability must be confirmed separately.</Notice>
      </div>
    </section>
    {related.length ? <section className="section section-soft"><div className="shell"><SectionHeading kicker="Related references" title={`More from ${product.range}.`} /><div className="catalogue-grid catalogue-grid-related">{related.map((item) => <article key={item.id}><Link className="catalogue-media" href={`/products/nutraxin/${item.slug}/`}><Image src={`/assets/media/products/nutraxin/${item.imageBase}-800.webp`} alt={item.altText} fill sizes="(max-width: 640px) 92vw, 300px" /></Link><div className="catalogue-copy"><h3><Link href={`/products/nutraxin/${item.slug}/`}>{item.name}</Link></h3><p>{item.packSize}</p></div></article>)}</div></div></section> : null}
    <FinalCta title="Discuss this catalogue reference with NovaPharm." />
  </>;
}

function PartnersPage() {
  const segmentImages = ["sourcing-direct-gmp", "partners-due-diligence", "sourcing-european-network", "technology-control-architecture"];
  return <><PageHero eyebrow="Partners" title="Partnerships built through qualification, not logo walls." intro="Structured routes for manufacturers, product owners, authorised suppliers, qualified buyers, logistics providers and technology partners." image="/assets/media/modules/partners-qualification.jpg" alt="Business and pharmaceutical specialists reviewing partnership evidence" /><section className="section"><div className="shell"><SectionHeading kicker="Collaboration ecosystem" title="Different partners need different proof." intro="No displayed category implies an existing NovaPharm relationship." /><div className="ecosystem-grid">{partnerTypes.map((type, index) => <article key={type} className={index < 4 ? "ecosystem-featured" : ""}>{index < 4 ? <div className="ecosystem-media"><ResponsiveImage src={`/assets/media/stories/${segmentImages[index]}.jpg`} alt="" /></div> : null}<span>{String(index + 1).padStart(2, "0")}</span><h2>{type}</h2><p>{index < 4 ? ["Technical, rights, quality and supply evidence are aligned before programme commitment.", "Qualification records, responsibilities and escalation routes remain visible.", "Authorisation, provenance, custody and continuity are reviewed for each source.", "System access and data exchange follow least privilege and controlled interfaces."][index] : "Scope, authority, evidence and decision ownership are defined before onboarding."}</p></article>)}</div></div></section><section className="section section-dark"><div className="shell"><SectionHeading kicker="Partner pathway" title="From opportunity to monitored performance." /><ol className="journey-track">{partnerJourney.map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, "0")}</span><strong>{step}</strong></li>)}</ol></div></section><FinalCta title="Begin a qualified partnership discussion." /></>;
}

function TechnologyPage() {
  return <><PageHero eyebrow="Technology" title="Digital infrastructure that makes evidence easier to govern." intro="The roadmap separates implemented foundations from capabilities in development and future plans." image="/assets/media/modules/technology-traceability.jpg" alt="Controlled pharmaceutical data and traceability workflow" /><IntelligencePricing /><section className="section"><div className="shell"><SectionHeading kicker="Maturity model" title="Status before spectacle." intro="Every capability is labelled by its real stage." /><div className="technology-stages">{Object.entries(technologyMaturity).map(([stage, items]) => <section key={stage}><span className={`maturity-label maturity-${stage}`}>{stage.replaceAll("_", " ")}</span><div>{items.map(([title, text]) => <article key={title}><h2>{title}</h2><p>{text}</p></article>)}</div></section>)}</div></div></section><section className="media-story media-story-reverse"><div className="media-story-media"><ResponsiveImage src="/assets/media/stories/technology-control-architecture.jpg" alt="Controlled information architecture connecting operational records" /></div><div className="media-story-copy"><span className="eyebrow">Unified architecture</span><h2>Records and documents remain connected without sharing an unsafe public boundary.</h2><p>Transactional records belong in the governed application database. Controlled documents use private SharePoint or approved storage, linked by immutable identifiers and server-side authorisation.</p><ul className="check-list"><li>Private-by-default documents</li><li>Version and approval evidence</li><li>Idempotent integration records</li></ul></div></section><section className="section section-soft"><div className="shell editorial-split"><div className="editorial-number">Responsible AI</div><div><h2>AI supports bounded review, not regulated approval.</h2><p>Provider-disabled defaults, approved sources, redaction, citations, abstention and accountable human review define the policy.</p><Link className="text-link" href="/technology/ai-governance/">Review the AI governance model </Link></div></div></section><FinalCta title="Discuss a controlled technology or integration partnership." /></>;
}

function AiGovernancePage() {
  const controls = [["Approved corpus", "Only registered public or authorised internal sources may support an answer."], ["Privacy", "Credentials, patient data, portal records and confidential documents are excluded from public retrieval."], ["Citation", "Material output must retain its source, passage, date and evidence status."], ["Abstention", "The system must say when approved evidence is insufficient."], ["Human authority", "AI cannot approve products, licences, suppliers, quality records or releases."], ["Audit", "Internal use records model, policy, user, purpose and outcome without logging secrets."]];
  return <><PageHero eyebrow="Responsible AI" title="AI may support review; it cannot become the authority." intro="Approved sources, capability boundaries, privacy, citations, abstention and accountable human decisions." /><section className="section"><div className="shell"><div className="principle-grid">{controls.map(([title, text], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><h2>{title}</h2><p>{text}</p></article>)}</div></div></section><section className="section section-dark"><div className="shell editorial-split"><div className="editorial-number">Prohibited</div><div><h2>No medical, safety or regulated decision is delegated to a public assistant.</h2><p>Patient-specific advice, adverse-event handling, quality-defect decisions, licence conclusions, product release, pricing, inventory promises and confidential retrieval remain outside the public AI boundary.</p></div></div></section><FinalCta title="Discuss responsible pharmaceutical technology." /></>;
}

function InsightsPage() {
  return <><PageHero eyebrow="Insights" title="Evidence-led perspectives for regulated pharmaceutical operators." intro="Six substantial articles examine quality, PLPI, oncology continuity, sourcing resilience and traceability without offering patient medical advice." image="/assets/media/modules/insights-evidence-editorial.jpg" alt="Editorial review of pharmaceutical evidence" /><section className="section"><div className="shell"><div className="article-grid article-grid-all">{articles.map((article, index) => <ArticleCard article={article} featured={index === 0} key={article.slug} />)}</div></div></section><FinalCta /></>;
}

export function ArticlePage({ article }: { readonly article: Article }) {
  const related = article.related.map((key) => articleBySourceKey.get(key)).filter((item): item is Article => Boolean(item));
  return <><article className="article-page"><header className="article-hero"><div className="article-hero-media"><ResponsiveImage src={article.heroImage} alt={`Editorial visual for ${article.title}`} priority /></div><div className="shell article-hero-copy"><Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Insights", href: "/news-insights/" }, { label: article.title }]} /><span className="eyebrow">{article.category}</span><h1>{article.title}</h1><p>{article.summary}</p><div className="article-byline"><span>{article.author}</span><time dateTime={article.published}>{new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(`${article.published}T12:00:00Z`))}</time><span>{readingTime(article)} min read</span></div></div></header><div className="shell article-layout"><aside className="article-aside"><strong>In this article</strong><ol>{article.sections.map((section, index) => <li key={section.heading}><a href={`#section-${index + 1}`}>{section.heading}</a></li>)}</ol><p>Jurisdiction: United Kingdom</p></aside><div className="article-body"><p className="article-lead">{article.summary}</p>{article.sections.map((section, index) => <section id={`section-${index + 1}`} key={section.heading}><h2>{section.heading}</h2>{section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}{section.list ? <ul>{section.list.map((item) => <li key={item}>{item}</li>)}</ul> : null}</section>)}<aside className="article-disclaimer"><strong>Scope</strong><p>{article.disclaimer}</p></aside><section className="article-sources"><h2>Sources and related NovaPharm material</h2><ul>{article.references.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}{article.internalLinks.map((link) => <li key={link.href}><a href={link.href}>{link.label}</a></li>)}</ul></section></div></div></article><section className="section section-soft"><div className="shell"><SectionHeading kicker="Related insights" title="Continue reading." /><div className="article-grid">{related.map((item) => <ArticleCard article={item} key={item.slug} />)}</div></div></section></>;
}

function ContactPage() {
  // Only an owner-verified managed deployment may expose the submission workflow.
  // Public/static release defaults to an explicit, non-collecting email route.
  return <ContactExperience managedEnabled={process.env.NOVAPHARM_MANAGED_CONTACT_VERIFIED === "true"} />;
}

function AccountPage() {
  const steps = ["Submit non-confidential company interest", "Internal eligibility and scope review", "Controlled invitation to the secure application", "Company and regulatory due diligence", "Private document upload and quarantine", "Quality, finance and commercial review", "Approval decision and audited status", "External identity invitation after approval"];
  return <><PageHero eyebrow="Business account" title="A controlled route to a future NovaPharm business account." intro="Submission never creates privileged access automatically. Qualification, evidence and approval remain required." image="/assets/media/modules/account-controlled-onboarding.jpg" alt="Controlled business account onboarding documentation" /><section className="section"><div className="shell"><StatusNotice /><SectionHeading kicker="Account pathway" title="Approval before access." intro="Public interest is separated from regulated due diligence and portal identity." /><ol className="journey-track account-journey">{steps.map((step, index) => <li key={step}><span>{String(index + 1).padStart(2, "0")}</span><strong>{step}</strong></li>)}</ol><Notice label="Private documents" variant="warning">Licences, insurance, bank evidence, contracts and quality records must be uploaded only through an invited, authenticated and private workflow. They are never accepted by email or stored in the public website.</Notice><a className="button button-primary" href="/contact/?enquiry=Pharmacy%20or%20wholesaler%20account&cta=account-interest">Register qualified account interest </a></div></section></>;
}

const legalItems = [
  ["Privacy notice", "/legal/privacy/", "Personal data, lawful bases, recipients, retention criteria and rights."],
  ["Cookie and storage notice", "/legal/cookies/", "Necessary storage, optional categories and preference controls."],
  ["Website terms", "/legal/terms/", "Corporate website and secure-platform use."],
  ["Accessibility", "/legal/accessibility/", "WCAG 2.2 AA target, testing and support."],
  ["Modern slavery and human rights", "/legal/modern-slavery/", "Voluntary ethical-sourcing and supply-chain policy."],
  ["Environment and carbon", "/legal/environment-carbon/", "Voluntary measurement and responsible-procurement statement."],
] as const;

function LegalHubPage() {
  return <><PageHero eyebrow="Legal and responsibility" title="Legal information, accountability and responsible business." intro="How NovaPharm governs website use, personal data, accessibility, ethical sourcing and developing environmental responsibilities." image="/assets/media/modules/legal-policy-governance.jpg" alt="Controlled policy and governance documents" /><section className="section"><div className="shell legal-grid">{legalItems.map(([title, href, text]) => <Link href={href} key={href}><h2>{title}</h2><p>{text}</p><strong>Read document </strong></Link>)}</div></section></>;
}

function PolicyPage({ page }: { readonly page: CorporatePage }) {
  const isPrivacy = page.slug === "legal/privacy";
  const isCookies = page.slug === "legal/cookies";
  const effective = isPrivacy || isCookies ? "11 July 2026" : "30 July 2026";
  const reviewed = isPrivacy ? "15 November 2026 (technical update; legal review pending)" : isCookies ? "9 November 2026 (technical update; legal review pending)" : "30 July 2026";
  const version = isPrivacy ? "1.4 · technical amendment" : isCookies ? "1.2 · technical amendment" : "2.0";
  return <><PageHero eyebrow="Legal and responsibility" title={page.heroTitle} intro={page.intro} />
    {isPrivacy ? <section className="section" aria-label="Privacy actions"><div className="shell">
      <p>Control optional cookies without losing access to public information. Your browser also controls permissions such as location, camera and microphone.</p>
      <div className="privacy-actions"><CookieSettingsButton className="button button-primary" /><Link href="/legal/cookies/">How cookies and analytics work</Link><Link href="/contact/?enquiry=General%20enquiry">Contact the Privacy Lead</Link></div>
    </div></section> : null}
    <section className="policy-meta"><div className="shell"><dl><div><dt>Effective</dt><dd>{effective}</dd></div><div><dt>Last reviewed</dt><dd>{reviewed}</dd></div><div><dt>Version</dt><dd>{version}</dd></div><div><dt>Document owner</dt><dd>NovaPharm Board</dd></div><div><dt>Review schedule</dt><dd>Annual or after material change</dd></div><div><dt>Approval status</dt><dd>Technical implementation; independent legal review remains pending where noted</dd></div></dl></div></section>
    <section className="section"><div className="shell policy-layout"><nav aria-label="Legal documents"><strong>Legal documents</strong>{legalItems.map(([title, href]) => <Link href={href} key={href}>{title}</Link>)}</nav><div className="policy-body">{page.sections?.map((section, index) => <section id={isPrivacy && index === 2 ? "business-enquiries" : undefined} key={section.title}><span className="section-number">{String(index + 1).padStart(2, "0")}</span><h2>{section.title}</h2>{section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}{section.bullets ? <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul> : null}{section.source ? <a href={section.source.href}>{section.source.label}</a> : null}</section>)}</div></div></section></>;
}

function FaqSection({ items }: { readonly items: readonly (readonly string[])[] }) {
  return <section className="section faq-section"><div className="shell"><SectionHeading kicker="Questions" title="Clear answers with explicit boundaries." /><div className="faq-list">{items.map(([question, answer]) => question && answer ? <details key={question}><summary>{question}</summary><p>{answer}</p></details> : null)}</div></div></section>;
}

export function CorporatePageRenderer({ page }: { readonly page: CorporatePage }) {
  switch (page.kind) {
    case "home": return <HomePage />;
    case "narrative": return <NarrativePage page={page} />;
    case "leadership": return <LeadershipPage />;
    case "services": return <ServicesPage />;
    case "regulatory": return <RegulatoryPage />;
    case "cro": return <CroPage />;
    case "oncology": return <OncologyPage />;
    case "products": return <ProductsPage />;
    case "nutraxin": return <NutraxinPage />;
    case "partners": return <PartnersPage />;
    case "technology": return <TechnologyPage />;
    case "ai-governance": return <AiGovernancePage />;
    case "insights": return <InsightsPage />;
    case "contact": return <ContactPage />;
    case "account": return <AccountPage />;
    case "legal-hub": return <LegalHubPage />;
    case "policy": return <PolicyPage page={page} />;
  }
}
