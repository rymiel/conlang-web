import { FrequencySection } from "../components/frequency";
import { useSite } from "../site/context";
import { PartsContent, SyllableSection } from "../site/stats";

export default function StatsPage() {
  const { statsSections } = useSite();
  const sections = [SyllableSection, PartsContent, ...statsSections, FrequencySection];
  return <div className="page-content stats-page">{sections.map((Section, i) => <Section key={i} />)}</div>;
}
