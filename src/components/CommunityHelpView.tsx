import { useState, type FormEvent } from 'react';
import { Users, Plus, CheckCircle2, AlertCircle } from 'lucide-react';
import type { CommunityAssistanceItem } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';
import { SECTORS } from '../lib/formatters.ts';

interface Props {
  items: CommunityAssistanceItem[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export default function CommunityHelpView({ items, isOnline, onRefresh }: Props) {
  const [filter, setFilter] = useState<'all' | CommunityAssistanceItem['entryType']>('all');
  const [showForm, setShowForm] = useState(false);
  const [entryType, setEntryType] = useState<CommunityAssistanceItem['entryType']>('supply_offer');
  const [title, setTitle] = useState('');
  const [sector, setSector] = useState<string>(SECTORS[0]);
  const [category, setCategory] = useState('Food & Water');
  const [description, setDescription] = useState('');
  const [quantityOrCount, setQuantityOrCount] = useState('');
  const [generalArea, setGeneralArea] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const visible = items.filter((i) => filter === 'all' || i.entryType === filter);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isOnline) {
      setError('Posting new community entries requires an active connection.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/community', {
        method: 'POST',
        body: JSON.stringify({
          entryType,
          title: title.trim(),
          sector,
          category: category.trim(),
          description: description.trim(),
          quantityOrCount: quantityOrCount.trim(),
          generalArea: generalArea.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save entry.');
      setNotice('Entry submitted for community network visibility without exposing personal contact details.');
      setTitle('');
      setDescription('');
      setQuantityOrCount('');
      setGeneralArea('');
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Community Help Network</h1>
          <p className="mt-1 text-sm text-[#77716C]">
            Privacy-conscious relief centres, volunteers, and community offers (sample data). No private contacts or exact home addresses are published.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#8B6F5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#765D4C]"
        >
          <Plus className="h-4 w-4" />
          {showForm ? 'Close Form' : 'Add Offer / Request'}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#36856A]/40 bg-[#EEF7F3] px-4 py-3 text-xs text-[#26644E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-4 py-3 text-xs text-[#A1332F]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSubmit} className="rq-panel space-y-3 rounded-xl p-5">
          <h2 className="font-display text-base font-semibold text-[#292522]">New Community Entry</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as CommunityAssistanceItem['entryType'])}
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
            >
              <option value="supply_offer">Supply Offer</option>
              <option value="volunteer_group">Volunteer Group</option>
              <option value="community_need">Community Need</option>
              <option value="relief_centre">Relief Centre</option>
            </select>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
            >
              {SECTORS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Category (e.g. Food & Water)"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
            />
            <input
              type="text"
              placeholder="Quantity / Volunteer Count"
              value={quantityOrCount}
              onChange={(e) => setQuantityOrCount(e.target.value)}
              required
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
            />
          </div>
          <input
            type="text"
            placeholder="General area only (no exact personal address)"
            value={generalArea}
            onChange={(e) => setGeneralArea(e.target.value)}
            required
            className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
          />
          <textarea
            rows={2}
            placeholder="Description (avoid entering personal phone numbers)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
            className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522]"
          />
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#8B6F5C] px-4 py-2 text-xs font-semibold text-white hover:bg-[#765D4C] disabled:opacity-60"
          >
            {submitting ? 'Submitting...' : 'Save Community Entry'}
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white p-1 w-fit">
        {(
          [
            ['all', 'All'],
            ['relief_centre', 'Relief Centres'],
            ['volunteer_group', 'Volunteers'],
            ['supply_offer', 'Offers'],
            ['community_need', 'Needs'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === k ? 'bg-[#E6E0F0] text-[#292522]' : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {visible.map((item) => (
          <div key={item.id} className="rq-panel rounded-xl p-5">
            <div className="flex items-start justify-between gap-2 text-xs">
              <span className="capitalize text-[#8B6F5C]">{item.entryType.replace('_', ' ')} · {item.category}</span>
              <span className={`capitalize font-medium ${item.status === 'verified' ? 'text-[#36856A]' : 'text-[#B87A1E]'}`}>
                {item.status}
              </span>
            </div>
            <h3 className="font-display mt-1 text-lg font-semibold text-[#292522]">{item.title}</h3>
            <p className="mt-1 text-xs leading-relaxed text-[#77716C]">{item.description}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E4E2] pt-3 text-xs text-[#77716C]">
              <span className="inline-flex items-center gap-1.5 text-[#292522]">
                <Users className="h-3.5 w-3.5 text-[#8B6F5C]" />
                {item.quantityOrCount}
              </span>
              <span>{item.generalArea}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
