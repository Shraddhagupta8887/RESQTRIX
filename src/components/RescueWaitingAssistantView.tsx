import { useEffect, useState } from 'react';
import { PhoneCall, HeartPulse, CheckSquare, Square, BookOpen } from 'lucide-react';
import {
  OFFLINE_GUIDANCE_PACKS,
  getCachedGuidancePacks,
  getChecklistProgress,
  setChecklistProgress,
  type MultilingualGuidance,
} from '../lib/offlineDb.ts';

export default function RescueWaitingAssistantView() {
  const [lang, setLang] = useState<'en' | 'hi' | 'mr'>('en');
  const [packs, setPacks] = useState<Record<'en' | 'hi' | 'mr', MultilingualGuidance>>(OFFLINE_GUIDANCE_PACKS);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    getCachedGuidancePacks().then(setPacks);
    getChecklistProgress().then(setChecked);
  }, []);

  const current = packs[lang];

  const toggleItem = async (key: string) => {
    const next = { ...checked, [key]: !checked[key] };
    setChecked(next);
    await setChecklistProgress(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Rescue Waiting Assistant</h1>
          <p className="mt-1 text-sm text-[#77716C]">
            Clear safety instructions, emergency contacts, checklist, and basic first-aid accessible completely offline.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white p-1">
          {(['en', 'hi', 'mr'] as const).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setLang(code)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                lang === code ? 'bg-[#E6E0F0] text-[#292522]' : 'text-[#77716C] hover:text-[#292522]'
              }`}
            >
              {packs[code].label}
            </button>
          ))}
        </div>
      </div>

      {/* Emergency Contacts */}
      <div className="rq-panel rounded-xl p-5">
        <div className="mb-3 flex items-center gap-2">
          <PhoneCall className="h-4 w-4 text-[#8B6F5C]" />
          <h2 className="font-display text-lg font-semibold text-[#292522]">Essential Emergency Contacts</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {current.emergencyContacts.map((c) => (
            <div key={c.number} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
              <div className="font-mono text-2xl font-bold text-[#8B6F5C] tabular-nums">{c.number}</div>
              <div className="mt-1 text-sm font-semibold text-[#292522]">{c.name}</div>
              <div className="mt-0.5 text-xs text-[#77716C]">{c.note}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Disaster Safety Guidance */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {current.safetyGuides.map((guide) => (
          <div key={guide.hazard} className="rq-panel rounded-xl p-5">
            <div className="mb-3 flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#D69A42]" />
              <h3 className="font-display text-base font-semibold text-[#292522]">{guide.hazard}</h3>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-[#77716C]">
              {guide.steps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-mono text-[#8B6F5C]">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Checklist + First Aid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rq-panel rounded-xl p-5">
          <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Emergency Preparation Checklist</h2>
          <div className="space-y-2">
            {current.checklist.map((item, idx) => {
              const key = `${lang}-${idx}`;
              const isDone = Boolean(checked[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleItem(key)}
                  className="flex w-full items-center gap-3 rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#B49A86]/55"
                >
                  {isDone ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-[#36856A]" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-[#77716C]" />
                  )}
                  <span className={isDone ? 'text-[#77716C] line-through' : 'text-[#292522]'}>{item}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rq-panel rounded-xl p-5">
          <div className="mb-3 flex items-center gap-2">
            <HeartPulse className="h-4 w-4 text-[#D9534F]" />
            <h2 className="font-display text-lg font-semibold text-[#292522]">Basic First-Aid Guidance</h2>
          </div>
          <div className="space-y-3">
            {current.firstAid.map((fa) => (
              <div key={fa.condition} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                <div className="text-sm font-semibold text-[#292522]">{fa.condition}</div>
                <p className="mt-1 text-xs leading-relaxed text-[#77716C]">{fa.action}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[11px] text-[#77716C]">{current.updatedAt}</p>
        </div>
      </div>
    </div>
  );
}
