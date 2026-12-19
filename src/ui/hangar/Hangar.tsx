import {
  aircraftName,
  FLEET,
  supportsCamera,
  type AircraftDefinition,
} from '@/config/fleet.catalog';
import { useUi } from '@/i18n/LanguageProvider';
import { Input } from '@ui-sdk/react/input';
import { Button } from '@ui-sdk/react/button';
import { LiveryStudio } from './LiveryStudio';
import { LIVERIES } from '@/config/liveries.catalog';
import { Check, ChevronRight, ScanEye, Paintbrush, Search, X } from 'lucide-react';
import { factoryFinish, sameFinish } from '@/aircraft/finish';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { AircraftId, FlightRuntime } from '@/contracts';
import { artwork, Options } from '../Controls';

type HangarHandle = Pick<
  FlightRuntime,
  'getFinish' | 'getAircraftCover' | 'setAircraft' | 'inspectAircraft' | 'applyFinish'
>;
type Category = AircraftDefinition['category'];
const fleet = (Object.keys(FLEET) as AircraftId[]).map((id) => {
  const definition: AircraftDefinition = FLEET[id];
  return { id, ...definition, name: aircraftName(id) };
});
const categories = [...new Set(fleet.map(({ category }) => category))];

function compact(text: string) {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function AircraftCover({
  item,
  handle,
  inside,
}: {
  item: (typeof fleet)[number];
  handle: HangarHandle;
  inside: boolean;
}) {
  const image = useRef<HTMLImageElement>(null);
  const finish = handle.getFinish(item.id);
  const [saved, setSaved] = useState<{ finish: typeof finish; url: string }>();
  const stock = sameFinish(finish, factoryFinish(item.id));
  useEffect(() => {
    if (inside || stock || saved?.finish === finish || !image.current) return;
    const controller = new AbortController();
    // Rendering a custom cover can decode a model. Wait until the card is in view.
    const observer = new IntersectionObserver((entries) => {
      if (controller.signal.aborted || !entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void handle
        .getAircraftCover(item.id, controller.signal)
        .then((url) => {
          if (!controller.signal.aborted && url) setSaved({ finish, url });
        })
        .catch(() => {
          /* Keep the flight photograph when a model cannot be loaded. */
        });
    });
    observer.observe(image.current);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [finish, handle, inside, item.id, saved, stock]);
  const cover = inside
    ? artwork(item.art + '/cockpit')
    : !stock && saved?.finish === finish
      ? saved.url
      : artwork(item.art + '/hangar');
  return (
    <img
      ref={image}
      loading="lazy"
      decoding="async"
      alt={item.name}
      className="tf-cover"
      key={String(inside)}
      src={cover}
    />
  );
}

export function Hangar({ handle, aircraft }: { handle: HangarHandle; aircraft: AircraftId }) {
  const { t, format } = useUi();
  const [studio, setStudio] = useState<AircraftId>();
  const [sessionOnly, setSessionOnly] = useState<AircraftId>();
  const [busy, setBusy] = useState<AircraftId>();
  const [deck, setDeck] = useState<AircraftId>();
  const [error, setError] = useState<AircraftId>();
  const [category, setCategory] = useState<Category | 'all'>('all');
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const index = useMemo(
    () =>
      fleet.map((item) => ({
        item,
        fields: [
          item.name,
          item.id,
          item.tag,
          ...(item.aliases ?? []),
          t(`aircraftTypes.${item.category}`),
          t(`aircraftTypes.${item.category}`, { lng: 'en' }),
          ...(item.family ? [item.family, t(`hangar.${item.family}`)] : []),
          ...(item.action
            ? [item.action, t(`action.${item.action}`), t(`hangar.${item.action}`)]
            : []),
        ].map(compact),
      })),
    [t],
  );
  const terms = query.split(/\s+/u).map(compact).filter(Boolean);
  const matches = index.filter(
    ({ item, fields }) =>
      (category === 'all' || item.category === category) &&
      terms.every((term) => fields.some((field) => field.includes(term))),
  );
  const count = format.number(fleet.length);
  const shown =
    matches.length === fleet.length ? count : format.number(matches.length) + ' / ' + count;
  const filter = (nextQuery: string, nextCategory = category) => {
    setQuery(nextQuery);
    setCategory(nextCategory);
    if (list.current) list.current.scrollTop = 0;
  };
  const clear = (nextCategory = category) => {
    filter('', nextCategory);
    search.current?.focus();
  };
  const board = async (id: AircraftId) => {
    setBusy(id);
    setError(undefined);
    try {
      await handle.setAircraft(id);
    } catch {
      setError(id);
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <div className="tf-hangar">
      <div className="tf-hangar-tools">
        <Options<Category | 'all'>
          label={t('hangar.filter')}
          options={[
            { id: 'all', label: t('atlas.all') },
            ...categories.map((id) => ({ id, label: t(`aircraftTypes.${id}`) })),
          ]}
          value={category}
          onChange={(next) => filter(query, next)}
        />
        <output aria-live="polite" aria-atomic="true">
          {t('hangar.count', { value: shown })}
        </output>
        <search className="tf-find">
          <form onSubmit={(e) => e.preventDefault()}>
            <Search size={17} />
            <Input
              ref={search}
              type="search"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('hangar.placeholder')}
              aria-label={t('hangar.search')}
              aria-description={t('hangar.placeholder')}
              value={query}
              onValueChange={(next) => filter(next)}
              onKeyDown={(event) => {
                if (event.key === 'Escape' && query && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  clear();
                }
              }}
            />
            <span className="tf-hint" aria-hidden="true">
              {t('hangar.search')}
            </span>
            {query && (
              <Button
                type="button"
                className="tf-plain"
                aria-label={t('atlas.clear')}
                onClick={() => clear()}
              >
                <X size={17} />
              </Button>
            )}
          </form>
        </search>
      </div>
      <div className="tf-results" ref={list}>
        {matches.length === 0 && (
          <div className="tf-empty">
            <h2>{t('hangar.none')}</h2>
            <Button className="tf-link" onClick={() => clear('all')}>
              {t('hangar.reset')} <ChevronRight size={15} />
            </Button>
          </div>
        )}
        <div className="tf-hangar-grid">
          {matches.map(({ item }) => (
            <section
              data-airframe={item.id}
              className="tf-jet"
              key={item.id}
              aria-label={item.name}
              aria-current={item.id === aircraft || undefined}
            >
              <div className="tf-hangar-view">
                <AircraftCover item={item} handle={handle} inside={deck === item.id} />
                <span className="tf-registration">{item.tag}</span>
                {item.action && deck !== item.id && (
                  <span className="tf-jet-mission">{t(`hangar.${item.action}`)}</span>
                )}

                {supportsCamera(item.id, 'cockpit') && (
                  <Button
                    className="tf-view-toggle"
                    aria-pressed={deck === item.id}
                    onClick={() => setDeck(deck === item.id ? undefined : item.id)}
                  >
                    <ScanEye size={16} />
                    {t(deck === item.id ? 'hangar.exterior' : 'camera.cockpit')}
                  </Button>
                )}
              </div>
              <div className="tf-hangar-info">
                {item.family && <div className="tf-eyebrow">{t(`hangar.${item.family}`)}</div>}
                <h2>{item.name}</h2>
                <dl>
                  <div>
                    <dt>{t('hangar.span')}</dt>
                    <dd>{format.number(item.span)} m</dd>
                  </div>
                  <div>
                    <dt>{t('hangar.speed')}</dt>
                    <dd>{format.number(item.motion.cruiseKt)} kt</dd>
                  </div>
                  <div>
                    <dt>{t('studio.paint')}</dt>
                    <dd>{LIVERIES[handle.getFinish(item.id).livery].name}</dd>
                  </div>
                </dl>
                <div className="tf-jet-actions">
                  <Button
                    className="tf-link"
                    disabled={busy !== undefined}
                    aria-haspopup="dialog"
                    onClick={() => setStudio(item.id)}
                  >
                    <Paintbrush size={17} />
                    {t('studio.edit')}
                  </Button>
                  {item.id === aircraft ? (
                    <span className="tf-current-aircraft">
                      <Check size={16} />
                      {t('hangar.current')}
                    </span>
                  ) : (
                    <Button
                      disabled={busy !== undefined}
                      className="tf-secondary"
                      onClick={() => board(item.id)}
                    >
                      {busy === item.id ? t('hangar.preparing') : t('hangar.switch')}
                      {busy !== item.id && <ChevronRight size={17} />}
                    </Button>
                  )}
                </div>
                {sessionOnly === item.id && <output>{t('studio.session')}</output>}
              </div>
            </section>
          ))}
        </div>
      </div>
      {error && (
        <p role="alert">
          {aircraftName(error)} · {t('hangar.error')}
        </p>
      )}
      {studio && (
        <LiveryStudio
          id={studio}
          handle={handle}
          dismiss={(stored) => {
            if (stored !== undefined) setSessionOnly(stored ? undefined : studio);
            setStudio(undefined);
          }}
        />
      )}
    </div>
  );
}
