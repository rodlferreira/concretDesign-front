import { useId, useState } from "react";
import { ArrowUpRight, MapPin } from "lucide-react";
import { useI18n } from "../i18n/I18n";
import {
  coverageAreas,
  coverageLocations,
  projectMapPoint,
} from "../lib/coverage";
import map from "../data/portugal-mainland.json";

export function CoverageMap() {
  const { t, locale } = useI18n();
  const [region, setRegion] = useState("all");
  const [activeId, setActiveId] = useState(coverageLocations[0].id);
  const gradientId = useId();
  const active = coverageLocations.find((place) => place.id === activeId)!;
  const visible = coverageLocations.filter(
    (place) => region === "all" || place.region === region,
  );
  const coveredDistricts = new Set(
    coverageLocations.map((place) => place.district),
  );
  const format = (value: number) =>
    new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 }).format(value);
  function selectRegion(id: string) {
    setRegion(id);
    if (id !== "all" && active.region !== id)
      setActiveId(coverageLocations.find((place) => place.region === id)!.id);
  }
  return (
    <section
      className="coverage-map-section section-pad"
      id="cobertura"
      aria-labelledby="coverage-title"
    >
      <figure className="coverage-map-figure">
        <div className="coverage-map-canvas">
          <span className="map-north" aria-hidden="true">
            <span>↑</span>N
          </span>
          <svg
            className="mainland-map"
            viewBox={map.viewBox}
            role="img"
            aria-label={`${t("coverage.title")} · ${active.name}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#d9b18b" />
                <stop offset=".5" stopColor="#bd8b63" />
                <stop offset="1" stopColor="#91603e" />
              </linearGradient>
            </defs>
            {map.districts.map((district) => (
              <path
                key={district.id}
                d={district.path}
                fillRule="evenodd"
                className={`map-district ${coveredDistricts.has(district.id) ? "map-district--covered" : ""} ${active.district === district.id ? "map-district--selected" : ""}`}
                style={
                  active.district === district.id
                    ? { fill: `url(#${gradientId})` }
                    : undefined
                }
              >
                <title>{district.name}</title>
              </path>
            ))}
            {coverageLocations.map((place) => {
              const point = projectMapPoint(place.coordinates);
              const selected = place.id === activeId;
              return (
                <g
                  key={place.id}
                  className={`coverage-location-pin ${selected ? "coverage-location-pin--active" : ""} ${region !== "all" && place.region !== region ? "coverage-location-pin--muted" : ""}`}
                  transform={`translate(${point.x} ${point.y})`}
                  data-location={place.name}
                >
                  <title>{place.name}</title>
                  {selected && <circle className="coverage-pin-halo" r="11" />}
                  <path d="M0 0C-2-3-5-6-5-9a5 5 0 0 1 10 0C5-6 2-3 0 0Z" />
                  <circle cy="-9" r="1.7" />
                </g>
              );
            })}
          </svg>
          <span className="coverage-map-selected-label" aria-hidden="true">
            {active.name}
          </span>
        </div>
        <figcaption className="coverage-map-caption">
          <span>
            <MapPin size={14} />
            {t("coverage.title")}
          </span>
          <a
            href="https://www.geoboundaries.org/"
            target="_blank"
            rel="noopener noreferrer"
          >
            geoBoundaries · DGT
          </a>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            © OpenStreetMap
          </a>
        </figcaption>
      </figure>
      <div className="coverage-map-content">
        <p className="eyebrow">{t("coverage.regions")}</p>
        <h2 id="coverage-title">{t("coverage.title")}</h2>
        <p className="coverage-intro">{t("coverage.text")}</p>
        <div className="coverage-location-total">
          <strong>{format(coverageLocations.length)}</strong>
          <span>{t("coverage.locations")}</span>
        </div>
        <div
          className="coverage-region-options"
          role="group"
          aria-label={t("coverage.regions")}
        >
          {[
            { id: "all", name: t("all"), count: coverageLocations.length },
            ...coverageAreas,
          ].map((area) => (
            <button
              type="button"
              key={area.id}
              aria-pressed={region === area.id}
              aria-controls="coverage-locations"
              onClick={() => selectRegion(area.id)}
            >
              <span>{format(area.count)}</span>
              {area.name}
            </button>
          ))}
        </div>
        <div className="coverage-selection" role="status" aria-live="polite">
          <h3>{active.name}</h3>
          <span>
            {coverageAreas.find((area) => area.id === active.region)?.name}
          </span>
        </div>
        <ul
          className="coverage-location-list"
          id="coverage-locations"
          aria-label={t("coverage.locations")}
        >
          {visible.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                aria-pressed={place.id === activeId}
                onClick={() => setActiveId(place.id)}
              >
                <MapPin size={15} strokeWidth={1.5} />
                <span>{place.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="coverage-demo">{t("coverage.precision")}</p>
        <a className="text-link coverage-portfolio-link" href="/portfolio">
          {t("portfolio.view")}
          <ArrowUpRight size={17} />
        </a>
      </div>
    </section>
  );
}
