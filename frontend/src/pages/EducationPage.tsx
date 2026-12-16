import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Bookmark, Edit3, Trash2, Search, X } from 'lucide-react';
import { api } from '../services/api';
import { EducationArticle } from '../types';
import { ConfirmDialog, EmptyState, Modal } from '../components/ui/DesignSystem';

interface EducationPageProps {
  globalSearch: string;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const EducationPage: React.FC<EducationPageProps> = ({ globalSearch, onNotify }) => {
  const [articles, setArticles] = useState<EducationArticle[]>([]);
  const [search, setSearch] = useState(globalSearch);
  const [category, setCategory] = useState('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [reader, setReader] = useState<EducationArticle | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EducationArticle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EducationArticle | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    category: 'Cardiology',
    summary: '',
    content: '',
  });

  const load = async (q?: string) => {
    try {
      const qs = q ? `?search=${encodeURIComponent(q)}` : '';
      const data = await api.get<EducationArticle[]>(`/education${qs}`);
      setArticles(data);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load articles');
    }
  };

  useEffect(() => {
    setSearch(globalSearch);
    load(globalSearch);
  }, [globalSearch]);

  const categories = useMemo(() => {
    const set = new Set(articles.map((a) => a.category));
    return ['All', ...Array.from(set)];
  }, [articles]);

  const hasActiveFilters = category !== 'All' || bookmarkedOnly || search.trim() !== '';

  const resetFilters = () => {
    setSearch('');
    setCategory('All');
    setBookmarkedOnly(false);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      if (category !== 'All' && a.category !== category) return false;
      if (bookmarkedOnly && !a.is_bookmarked) return false;
      if (q) {
        const hay = `${a.title} ${a.category} ${a.summary} ${a.content} ${a.author_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [articles, category, bookmarkedOnly, search]);

  const toggleBookmark = async (art: EducationArticle) => {
    try {
      await api.put(`/education/${art.id}`, { is_bookmarked: !art.is_bookmarked });
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/education/${editing.id}`, form);
        onNotify('success', 'Article updated');
      } else {
        await api.post('/education', form);
        onNotify('success', 'Article published');
      }
      setFormOpen(false);
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save article');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.del(`/education/${deleteTarget.id}`);
      onNotify('success', 'Article deleted');
      setDeleteTarget(null);
      await load(globalSearch);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-clinic-black sm:text-3xl">Patient Education</h1>
          <p className="text-xs text-clinic-muted sm:text-sm">
            Clinical guides, patient care instructions, and billing educational resources
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setForm({ title: '', category: 'Cardiology', summary: '', content: '' });
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-full bg-clinic-black px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4 text-clinic-pink" /> New Article
        </button>
      </div>

      <div className="space-y-2.5 rounded-2xl bg-clinic-surface p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3.5 top-2.5 h-3.5 w-3.5 text-clinic-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search articles, topics, or authors..."
              className="w-full rounded-full bg-white py-1.5 pl-9 pr-8 text-xs font-medium focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear education search"
                className="absolute right-2.5 top-1.5 rounded-full p-0.5 text-clinic-muted hover:text-clinic-black"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setBookmarkedOnly((b) => !b)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              bookmarkedOnly ? 'bg-clinic-pink text-clinic-black' : 'bg-white text-clinic-charcoal hover:bg-clinic-pinkSoft'
            }`}
          >
            <Bookmark className="h-3.5 w-3.5" /> Bookmarked Only
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-clinic-black hover:bg-clinic-pinkSoft"
            >
              Clear filters
            </button>
          )}
          <span className="text-xs font-medium text-clinic-muted">
            Showing {filtered.length} of {articles.length}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                category === c ? 'bg-clinic-black text-white' : 'bg-white text-clinic-charcoal hover:bg-clinic-pinkSoft'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" />}
          title="No educational articles"
          description="Publish patient care guides or clear active search and category filters."
          action={
            hasActiveFilters ? (
              <button type="button" onClick={resetFilters} className="rounded-full bg-clinic-black px-5 py-2 text-xs font-semibold text-white">
                Clear Filters
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((art) => (
            <div key={art.id} className="flex flex-col justify-between rounded-3xl bg-clinic-surface p-5 space-y-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-clinic-yellow px-3 py-0.5 text-[11px] font-bold">
                    {art.category}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleBookmark(art)}
                    className={`rounded-full p-1.5 ${art.is_bookmarked ? 'bg-clinic-pink text-clinic-black' : 'bg-white text-clinic-muted'}`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                  </button>
                </div>
                <h3 className="mt-3 text-base font-bold text-clinic-black">{art.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-clinic-muted line-clamp-3">{art.summary}</p>
              </div>

              <div className="flex items-center justify-between border-t border-clinic-border pt-3 text-xs">
                <span className="font-medium text-clinic-charcoal">{art.author_name}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReader(art)}
                    className="rounded-full bg-clinic-black px-3 py-1 font-semibold text-white"
                  >
                    Read
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(art);
                      setForm({ title: art.title, category: art.category, summary: art.summary, content: art.content });
                      setFormOpen(true);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(art)}
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-rose-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={Boolean(reader)} onClose={() => setReader(null)} title={reader?.title || ''} subtitle={`${reader?.category} · ${reader?.author_name}`}>
        <div className="space-y-3 text-sm leading-relaxed text-clinic-charcoal">
          <p className="rounded-2xl bg-clinic-surface p-3.5 font-medium">{reader?.summary}</p>
          <p className="whitespace-pre-line">{reader?.content}</p>
        </div>
      </Modal>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Article' : 'Publish Educational Article'}>
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">Title *</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Category *</label>
            <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Summary *</label>
            <textarea required rows={2} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Full Article Content *</label>
            <textarea required rows={5} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="w-full rounded-2xl border border-clinic-border bg-white px-3.5 py-2 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="rounded-full bg-clinic-surface px-5 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={saving} className="rounded-full bg-clinic-black px-6 py-2 text-sm font-semibold text-white">Save Article</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog open={Boolean(deleteTarget)} title="Delete Article" message={`Delete "${deleteTarget?.title}"?`} onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} loading={saving} />
    </div>
  );
};
