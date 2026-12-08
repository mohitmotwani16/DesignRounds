import { ArrowRight, TrendingUp } from "lucide-react";
import { track } from "../analytics.js";
import { LEARN_PATH, topicMeta, topicPath } from "../learn/catalog.js";
import { useTrending } from "../learn/useTrending.js";
import { Link } from "../router.js";

// A numbered list of the guides most read this week (src/learn/useTrending.js).
//   hub:     the Learn front page, with each guide's one-line description
//   article: the end of a guide, leaving out the guide being read
//   home:    the home page, a way into the handbook for visitors not ready to practise
export function TrendingGuides({ variant = "hub", exclude = null, limit = 8, title = "Trending this week", lede = null }) {
  const { source, topics } = useTrending();
  const list = topics.filter((entry) => entry.slug !== exclude).slice(0, limit).map((entry) => ({ ...entry, meta: topicMeta(entry.slug) }));
  if (!list.length) return null;
  const headingId = `trending-${variant}`;

  return (
    <section className={`trending trending-${variant}`} aria-labelledby={headingId}>
      <div className="trending-head">
        <h2 id={headingId}><TrendingUp size={18} aria-hidden="true" /> {title}</h2>
        {lede && <p>{lede}</p>}
      </div>
      <ol className="trending-list">
        {list.map(({ slug, rising, meta }, index) => (
          <li key={slug}>
            <Link to={topicPath(slug)} onClick={() => track("trending_clicked", { slug, surface: variant, position: index + 1, source })}>
              <span className="trending-rank" aria-hidden="true">{index + 1}</span>
              <span className="trending-text">
                <strong>{variant === "hub" || variant === "home" ? meta.title : meta.short}</strong>
                {variant === "hub" && <small>{meta.description}</small>}
              </span>
              {rising && <span className="trending-rising">Rising</span>}
            </Link>
          </li>
        ))}
      </ol>
      {variant === "home" && <Link className="lp-text-link" to={LEARN_PATH}>Browse all free guides <ArrowRight size={15} /></Link>}
    </section>
  );
}
