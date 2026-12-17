import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  ExternalLink,
  FolderPlus,
  Globe,
  Link2,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Upload,
  Wifi,
  X
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useFoodi } from '../context/FoodiContext';
import { DISH_GALLERY } from '../lib/seedData';
import { formatShortFcfa } from '../lib/format';
import {
  CATEGORY_EMOJI_CHOICES,
  compressDishImageToBlob,
  isValidImageUrl
} from '../lib/imageUtils';
import { uploadDishImageToStorage } from '../lib/supabaseSync';
import type { MenuItem } from '../types/foodi';

const QR_ORIGIN_STORAGE_KEY = 'foodi_qr_custom_origin_v1';
const CUSTOM_PHOTOS_STORAGE_KEY = 'foodi_custom_dish_photos_v1';

// Photos culinaires par défaut (les 5 vrais visuels de nourriture + vos photos importées)
const FOOD_GALLERY = DISH_GALLERY.slice(0, 5);

function loadCustomPhotos(restaurantId: string): string[] {
  try {
    const raw = localStorage.getItem(`${CUSTOM_PHOTOS_STORAGE_KEY}_${restaurantId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveCustomPhotos(restaurantId: string, list: string[]) {
  try {
    localStorage.setItem(
      `${CUSTOM_PHOTOS_STORAGE_KEY}_${restaurantId}`,
      JSON.stringify(list.slice(0, 12))
    );
  } catch {
    // ignore quota errors
  }
}

function resolveDefaultQrOrigin(): { origin: string; isLocalhost: boolean; usesLanIp: boolean } {
  if (typeof window === 'undefined') {
    return { origin: 'https://app.foodi.sn', isLocalhost: false, usesLanIp: false };
  }
  const hostname = window.location.hostname;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  const lanOrigin = typeof __FOODI_LAN_ORIGIN__ !== 'undefined' ? __FOODI_LAN_ORIGIN__ : '';

  if (isLocal && lanOrigin) {
    return { origin: lanOrigin, isLocalhost: true, usesLanIp: true };
  }
  return { origin: window.location.origin, isLocalhost: isLocal, usesLanIp: false };
}

interface MenuQrViewProps {
  onOpenPublicMenu: (table?: string) => void;
}

export const MenuQrView: React.FC<MenuQrViewProps> = ({ onOpenPublicMenu }) => {
  const {
    currentRestaurant,
    categories,
    menuItems,
    addCategory,
    deleteCategory,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    toggleItemAvailability,
    isCloudSession,
    showToast
  } = useFoodi();

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [qrTable, setQrTable] = useState<string>('Table 04');
  const [customOrigin, setCustomOrigin] = useState<string>(() => {
    try {
      return localStorage.getItem(QR_ORIGIN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [editingOrigin, setEditingOrigin] = useState<boolean>(false);

  // Filtre catégorie dans la liste des plats + ajout catégorie dans la section Catégories
  const [selectedFilterCat, setSelectedFilterCat] = useState<string>('all');
  const [catCreatorOpen, setCatCreatorOpen] = useState<boolean>(false);
  const [newCatName, setNewCatName] = useState<string>('');
  const [newCatEmoji, setNewCatEmoji] = useState<string>('🍲');
  const [catError, setCatError] = useState<string | null>(null);

  // Modale ajout / édition plat
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [priceFcfa, setPriceFcfa] = useState('3000');
  const [description, setDescription] = useState('');
  const [optionsText, setOptionsText] = useState('Piment doux, Piment fort, Sans piment');
  const [imageUrl, setImageUrl] = useState('');
  const [isPopular, setIsPopular] = useState(true);

  // Ajout catégorie inline dans la modale plat
  const [inlineCatOpen, setInlineCatOpen] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatEmoji, setInlineCatEmoji] = useState('🥗');
  const [inlineCatError, setInlineCatError] = useState<string | null>(null);

  // Ajout photo personnalisée (fichier ou URL)
  const [customPhotos, setCustomPhotos] = useState<string[]>(() =>
    currentRestaurant ? loadCustomPhotos(currentRestaurant.id) : []
  );
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [photoUrlDraft, setPhotoUrlDraft] = useState('');

  if (!currentRestaurant) return null;

  const detected = resolveDefaultQrOrigin();
  const normalizedCustom = customOrigin.trim().replace(/\/+$/, '');
  const baseOrigin = normalizedCustom || detected.origin;
  const publicUrl = `${baseOrigin}/#/m/${encodeURIComponent(currentRestaurant.slug)}${
    qrTable && qrTable !== 'Général' ? `?table=${encodeURIComponent(qrTable)}` : ''
  }`;

  const saveCustomOrigin = (value: string) => {
    setCustomOrigin(value);
    try {
      if (value.trim()) {
        localStorage.setItem(QR_ORIGIN_STORAGE_KEY, value.trim());
      } else {
        localStorage.removeItem(QR_ORIGIN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const registerCustomPhoto = (url: string) => {
    setCustomPhotos((prev) => {
      const next = [url, ...prev.filter((u) => u !== url)].slice(0, 12);
      saveCustomPhotos(currentRestaurant.id, next);
      return next;
    });
  };

  const removeCustomPhoto = (url: string) => {
    setCustomPhotos((prev) => {
      const next = prev.filter((u) => u !== url);
      saveCustomPhotos(currentRestaurant.id, next);
      return next;
    });
    if (imageUrl === url) {
      setImageUrl('');
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setUploadingPhoto(true);
    try {
      const { blob, previewDataUrl } = await compressDishImageToBlob(file);

      if (isCloudSession && currentRestaurant) {
        const up = await uploadDishImageToStorage(currentRestaurant.id, blob);
        if (up.ok && up.publicUrl) {
          setImageUrl(up.publicUrl);
          registerCustomPhoto(up.publicUrl);
          showToast('☁️ Photo importée sur Supabase Storage !');
          return;
        }
      }

      setImageUrl(previewDataUrl);
      registerCustomPhoto(previewDataUrl);
      showToast('📸 Photo de plat importée et optimisée !');
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : "Impossible d'importer cette image."
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleApplyPhotoUrl = () => {
    const trimmed = photoUrlDraft.trim();
    if (!isValidImageUrl(trimmed)) {
      setPhotoError("Lien invalide. Utilisez une URL commençant par https:// (image JPG/PNG/WebP).");
      return;
    }
    setPhotoError(null);
    setImageUrl(trimmed);
    registerCustomPhoto(trimmed);
    setPhotoUrlDraft('');
    setUrlInputOpen(false);
    showToast('✓ Photo ajoutée depuis le lien');
  };

  const handleCreateMainCategory = (e: React.FormEvent) => {
    e.preventDefault();
    setCatError(null);
    const res = addCategory({ name: newCatName, emoji: newCatEmoji });
    if (!res.ok) {
      setCatError(res.error ?? 'Impossible de créer cette catégorie.');
      return;
    }
    setNewCatName('');
    setCatCreatorOpen(false);
    if (res.category) {
      setSelectedFilterCat(res.category.id);
    }
  };

  const handleCreateInlineCategory = () => {
    setInlineCatError(null);
    const res = addCategory({ name: inlineCatName, emoji: inlineCatEmoji });
    if (!res.ok) {
      setInlineCatError(res.error ?? 'Nom invalide');
      return;
    }
    if (res.category) {
      setCategoryId(res.category.id);
    }
    setInlineCatName('');
    setInlineCatOpen(false);
  };

  const openCreateForm = () => {
    setEditingId(null);
    setName('');
    setCategoryId(
      selectedFilterCat !== 'all' ? selectedFilterCat : categories[0]?.id ?? ''
    );
    setPriceFcfa('3000');
    setDescription('');
    setOptionsText('Piment doux, Piment fort, Sans piment');
    setImageUrl('');
    setIsPopular(true);
    setPhotoError(null);
    setUrlInputOpen(false);
    setInlineCatOpen(false);
    setInlineCatError(null);
    setFormOpen(true);
  };

  const openEditForm = (dish: MenuItem) => {
    setEditingId(dish.id);
    setName(dish.name);
    setCategoryId(dish.categoryId);
    setPriceFcfa(String(dish.priceFcfa));
    setDescription(dish.description);
    setOptionsText(dish.options.join(', '));
    setImageUrl(dish.imageUrl);
    setIsPopular(dish.isPopular);
    setPhotoError(null);
    setUrlInputOpen(false);
    setInlineCatOpen(false);
    setInlineCatError(null);
    setFormOpen(true);
  };

  const handleSaveDish = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = parseInt(priceFcfa, 10) || 1000;
    const opts = optionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (editingId) {
      updateMenuItem(editingId, {
        name,
        categoryId,
        priceFcfa: parsedPrice,
        description,
        options: opts,
        imageUrl,
        isPopular
      });
    } else {
      addMenuItem({
        name,
        categoryId: categoryId || categories[0]?.id || '',
        priceFcfa: parsedPrice,
        description,
        options: opts,
        imageUrl,
        isPopular
      });
    }
    setFormOpen(false);
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      showToast('✓ Lien du menu client copié ! Partagez-le sur WhatsApp.');
    } catch {
      showToast(publicUrl);
    }
  };

  const visibleMenuItems =
    selectedFilterCat === 'all'
      ? menuItems
      : menuItems.filter((m) => m.categoryId === selectedFilterCat);

  const allCustomPhotos = useMemo(() => {
    const fromMenu = menuItems
      .map((m) => m.imageUrl)
      .filter((u) => Boolean(u) && !FOOD_GALLERY.some((g) => g.url === u));
    return Array.from(new Set([...customPhotos, ...fromMenu])).slice(0, 16);
  }, [customPhotos, menuItems]);

  const isCustomActivePhoto =
    Boolean(imageUrl) && !FOOD_GALLERY.some((g) => g.url === imageUrl);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* GESTION DES CATÉGORIES, PLATS & RUPTURE 1-CLIC */}
      <div className="xl:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Menu &amp; Rupture de Stock (1 Clic)</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Toute modification ou rupture s&apos;applique immédiatement en caisse et sur le menu QR client.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCatError(null);
                setCatCreatorOpen((v) => !v);
              }}
              className="foodi-card px-3.5 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 hover:border-[var(--brand-primary)] transition"
            >
              <FolderPlus className="w-4 h-4 text-[var(--brand-primary)]" />
              <span>+ Catégorie</span>
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="btn-accent px-4 py-2.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md"
            >
              <Plus className="w-4 h-4" />
              <span>Ajouter un plat</span>
            </button>
          </div>
        </div>

        {/* SECTION CATÉGORIES DU MENU (FILTRE + AJOUT + SUPPRESSION VIDE) */}
        <div className="foodi-card rounded-2xl p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-[var(--text-primary)]">
              Catégories du menu ({categories.length})
            </div>
            <button
              type="button"
              onClick={() => {
                setCatError(null);
                setCatCreatorOpen((v) => !v);
              }}
              className="text-[11px] font-extrabold text-[var(--brand-accent)] hover:underline inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{catCreatorOpen ? 'Fermer' : 'Ajouter une catégorie'}</span>
            </button>
          </div>

          <div className="flex overflow-x-auto no-scrollbar sm:flex-wrap items-center gap-2 pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => setSelectedFilterCat('all')}
              className={`shrink-0 whitespace-nowrap min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                selectedFilterCat === 'all'
                  ? 'btn-brand border-transparent'
                  : 'foodi-soft border-[var(--app-border)] hover:border-[var(--brand-primary)]'
              }`}
            >
              🍲 Tous ({menuItems.length})
            </button>
            {categories.map((cat) => {
              const count = menuItems.filter((m) => m.categoryId === cat.id).length;
              const active = selectedFilterCat === cat.id;
              return (
                <div
                  key={cat.id}
                  className={`shrink-0 inline-flex items-center rounded-full border transition ${
                    active
                      ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                      : 'foodi-soft border-[var(--app-border)] hover:border-[var(--brand-primary)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFilterCat(cat.id)}
                    className="px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1"
                  >
                    <span>{cat.emoji}</span>
                    <span>{cat.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        active ? 'bg-white/20 text-white' : 'bg-black/5 text-[var(--text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                  {count === 0 && categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = deleteCategory(cat.id);
                        if (res.ok && selectedFilterCat === cat.id) {
                          setSelectedFilterCat('all');
                        }
                      }}
                      className={`pr-2 pl-0.5 py-1.5 rounded-r-full transition ${
                        active
                          ? 'text-white/80 hover:text-white'
                          : 'text-[var(--text-muted)] hover:text-red-600'
                      }`}
                      title={`Supprimer la catégorie vide « ${cat.name} »`}
                      aria-label={`Supprimer catégorie ${cat.name}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Formulaire rapide d'ajout de catégorie */}
          {catCreatorOpen && (
            <form
              onSubmit={handleCreateMainCategory}
              className="rounded-2xl foodi-soft border border-[var(--app-border-strong)] p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-10 h-10 rounded-xl bg-white border border-[var(--app-border-strong)] flex items-center justify-center text-xl shrink-0">
                  {newCatEmoji}
                </div>
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Ex: Poissons braisés, Salades, Burgers, Petit-déjeuner..."
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-semibold outline-none focus:border-[var(--brand-accent)]"
                />
                <button
                  type="submit"
                  className="btn-brand px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Créer</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {CATEGORY_EMOJI_CHOICES.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNewCatEmoji(em)}
                    className={`w-8 h-8 rounded-lg text-base flex items-center justify-center transition ${
                      newCatEmoji === em
                        ? 'bg-[var(--brand-primary)] shadow-sm scale-105'
                        : 'bg-white border border-[var(--app-border)] hover:border-[var(--brand-primary)]'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>

              {catError && <p className="text-[11px] font-bold text-red-600">{catError}</p>}
            </form>
          )}
        </div>

        {/* LISTE DES PLATS */}
        <div className="space-y-2.5">
          {visibleMenuItems.length === 0 ? (
            <div className="foodi-card rounded-2xl p-8 text-center space-y-3">
              <div className="text-xs text-[var(--text-muted)]">
                Aucun plat dans cette catégorie pour le moment.
              </div>
              <button
                type="button"
                onClick={openCreateForm}
                className="btn-accent px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter le premier plat</span>
              </button>
            </div>
          ) : (
            visibleMenuItems.map((dish) => {
              const cat = categories.find((c) => c.id === dish.categoryId);
              return (
                <div
                  key={dish.id}
                  className="foodi-card rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    {dish.imageUrl ? (
                      <img
                        src={dish.imageUrl}
                        alt={dish.name}
                        className={`w-14 h-14 rounded-xl object-cover shrink-0 ${
                          !dish.isAvailable ? 'grayscale opacity-50' : ''
                        }`}
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl foodi-soft border border-[var(--app-border)] flex items-center justify-center text-xl shrink-0">
                        🍲
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold truncate">{dish.name}</div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {cat ? `${cat.emoji} ${cat.name}` : 'Plat'} •{' '}
                        <strong className="text-[var(--text-primary)] tabular-nums">
                          {formatShortFcfa(dish.priceFcfa)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[var(--app-border)] shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleItemAvailability(dish.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                        dish.isAvailable
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-red-100 text-red-700 hover:bg-red-200'
                      }`}
                    >
                      {dish.isAvailable ? '● En stock' : '✕ Rupture'}
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(dish)}
                        className="w-10 h-10 rounded-xl foodi-soft hover:bg-white border border-[var(--app-border)] flex items-center justify-center"
                        aria-label="Modifier"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMenuItem(dish.id)}
                        className="w-10 h-10 rounded-xl foodi-soft text-red-600 hover:bg-red-50 border border-[var(--app-border)] flex items-center justify-center"
                        aria-label="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* PANNEAU QR CODE IMPRIMABLE & LIEN CLIENT PUBLIC */}
      <div className="xl:col-span-4 foodi-card rounded-[24px] p-5 space-y-4">
        <div>
          <h3 className="text-base font-extrabold">QR Code Menu &amp; Tables</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Vos clients scannent et commandent sans installer d&apos;application.
          </p>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
            Affecter le QR Code à :
          </label>
          <select
            value={qrTable}
            onChange={(e) => setQrTable(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs font-bold bg-white"
          >
            <option value="Général">Lien Général (WhatsApp / Livraison)</option>
            <option value="Table 01">Table 01</option>
            <option value="Table 02">Table 02</option>
            <option value="Table 03">Table 03</option>
            <option value="Table 04">Table 04</option>
            <option value="Table 05">Table 05</option>
            <option value="Comptoir">Comptoir / Rue</option>
          </select>
        </div>

        {/* Carte QR Imprimable */}
        <div className="printable-area rounded-2xl p-5 bg-[#FAF9F5] border-2 border-dashed border-[var(--brand-primary)] text-center space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-[var(--brand-primary)]">
            {currentRestaurant.name}
          </div>
          <div className="inline-block p-2.5 bg-white rounded-2xl shadow-sm border border-black/5">
            <QRCodeSVG
              value={publicUrl}
              size={184}
              level="M"
              includeMargin={true}
              bgColor="#FFFFFF"
              fgColor="#111827"
            />
          </div>
          <div className="text-sm font-extrabold">Scannez pour commander</div>
          <div className="text-[11px] font-bold text-[var(--text-secondary)]">
            {qrTable} • Paiement Wave / Orange Money / Espèces
          </div>
        </div>

        {/* Statut & Adresse encodée dans le QR Code */}
        <div className="rounded-2xl p-3 bg-[var(--app-surface-soft)] border border-[var(--app-border)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[var(--brand-primary)]">
              {detected.usesLanIp && !normalizedCustom ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>QR prêt pour scan mobile (Wi-Fi local)</span>
                </>
              ) : (
                <>
                  <Globe className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0" />
                  <span>Lien public encodé</span>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setEditingOrigin((v) => !v)}
              className="text-[10.5px] font-bold text-[var(--brand-accent)] hover:underline shrink-0"
            >
              {editingOrigin ? 'Fermer' : 'Modifier URL'}
            </button>
          </div>

          <div className="text-[10.5px] font-mono text-[var(--text-secondary)] bg-white px-2.5 py-1.5 rounded-xl border border-[var(--app-border)] break-all select-all">
            {publicUrl}
          </div>

          {detected.usesLanIp && !normalizedCustom && (
            <p className="text-[10.5px] text-[var(--text-muted)] leading-snug">
              Connectez votre téléphone au <strong>même Wi-Fi</strong> que ce PC : le scan ouvrira
              directement le menu et vos commandes apparaîtront en direct dans la Cuisine KDS.
            </p>
          )}

          {editingOrigin && (
            <div className="pt-1 space-y-1.5">
              <label className="block text-[10.5px] font-bold text-[var(--text-secondary)]">
                Domaine personnalisé (ex: https://app.foodi.sn ou tunnel public)
              </label>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={customOrigin}
                  onChange={(e) => saveCustomOrigin(e.target.value)}
                  placeholder={detected.origin}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border border-[var(--app-border-strong)] bg-white text-[11px] outline-none focus:border-[var(--brand-primary)]"
                />
                {customOrigin && (
                  <button
                    type="button"
                    onClick={() => saveCustomOrigin('')}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-[var(--app-border-strong)] text-[10.5px] font-bold text-[var(--text-secondary)]"
                  >
                    Auto
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onOpenPublicMenu(qrTable !== 'Général' ? qrTable : undefined)}
            className="w-full py-2.5 rounded-full btn-brand text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Tester le Menu Client maintenant</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={copyLink}
              className="py-2 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-xs font-bold inline-flex items-center justify-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copier lien</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2 rounded-xl foodi-soft border border-[var(--app-border-strong)] text-xs font-bold inline-flex items-center justify-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimer QR</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODALE AJOUT / MODIFICATION DE PLAT */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSaveDish}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 pb-safe shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {editingId ? 'Modifier le plat' : 'Nouveau plat au menu'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="w-8 h-8 rounded-full foodi-soft flex items-center justify-center"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Nom du plat *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Mafé Bœuf Maison"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                    Prix (FCFA) *
                  </label>
                  <input
                    required
                    type="number"
                    min={100}
                    step={50}
                    value={priceFcfa}
                    onChange={(e) => setPriceFcfa(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold text-[var(--text-secondary)]">
                      Catégorie
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setInlineCatError(null);
                        setInlineCatOpen((v) => !v);
                      }}
                      className="text-[10.5px] font-extrabold text-[var(--brand-accent)] hover:underline inline-flex items-center gap-0.5"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{inlineCatOpen ? 'Fermer' : 'Nouvelle'}</span>
                    </button>
                  </div>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.emoji} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Création rapide d'une nouvelle catégorie sans quitter le formulaire */}
              {inlineCatOpen && (
                <div className="rounded-2xl foodi-soft border border-[var(--app-border-strong)] p-3 space-y-2">
                  <div className="text-[11px] font-extrabold text-[var(--brand-primary)]">
                    Créer une nouvelle catégorie
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-9 h-9 rounded-xl bg-white border border-[var(--app-border-strong)] flex items-center justify-center text-lg shrink-0">
                      {inlineCatEmoji}
                    </span>
                    <input
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      placeholder="Ex: Poissons, Salades, Burgers..."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--app-border-strong)] bg-white text-xs font-semibold outline-none focus:border-[var(--brand-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineCategory}
                      className="btn-brand px-3 py-2 rounded-xl text-xs font-extrabold shrink-0"
                    >
                      Ajouter
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {CATEGORY_EMOJI_CHOICES.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setInlineCatEmoji(em)}
                        className={`w-7 h-7 rounded-lg text-sm flex items-center justify-center transition ${
                          inlineCatEmoji === em
                            ? 'bg-[var(--brand-primary)]'
                            : 'bg-white border border-[var(--app-border)]'
                        }`}
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                  {inlineCatError && (
                    <p className="text-[11px] font-bold text-red-600">{inlineCatError}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Description courte
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ingrédients ou accompagnement..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--text-secondary)] mb-1">
                  Options (séparées par des virgules)
                </label>
                <input
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--app-border-strong)] text-sm"
                />
              </div>

              {/* PHOTO DU PLAT : IMPORT PERSO + LIEN URL + GALERIE FOODI */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold text-[var(--text-secondary)]">
                    Photo du plat
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoError(null);
                      setUrlInputOpen((v) => !v);
                    }}
                    className="text-[10.5px] font-extrabold text-[var(--brand-primary)] hover:underline inline-flex items-center gap-1"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>{urlInputOpen ? 'Fermer lien' : 'Ou coller un lien image'}</span>
                  </button>
                </div>

                {/* Aperçu actif + Bouton importer / appareil photo */}
                <div className="rounded-2xl foodi-soft border border-[var(--app-border)] p-3 flex items-center gap-3">
                  <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-white border border-[var(--app-border-strong)] shrink-0 flex items-center justify-center">
                    {imageUrl ? (
                      <>
                        <img
                          src={imageUrl}
                          alt="Aperçu du plat"
                          className="w-full h-full object-cover"
                        />
                        {isCustomActivePhoto && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-white text-[9px] font-bold">
                            Perso
                          </span>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-[var(--text-muted)] gap-1 p-1 text-center">
                        <Camera className="w-5 h-5" />
                        <span className="text-[9px] font-bold leading-tight">Aucune photo</span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-xs font-extrabold text-[var(--text-primary)]">
                      Ajoutez votre propre photo de plat
                    </div>
                    <p className="text-[10.5px] text-[var(--text-muted)] leading-snug">
                      Depuis votre galerie, PC ou appareil photo (optimisée automatiquement pour la 2G/3G).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                        className="btn-accent px-3 py-1.5 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        {uploadingPhoto ? (
                          <span>Optimisation...</span>
                        ) : (
                          <>
                            <Upload className="w-3.5 h-3.5" />
                            <span>Importer une photo</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Champ optionnel URL image */}
                {urlInputOpen && (
                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={photoUrlDraft}
                      onChange={(e) => setPhotoUrlDraft(e.target.value)}
                      placeholder="https://exemple.com/mon-plat.jpg"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-[var(--app-border-strong)] text-xs outline-none focus:border-[var(--brand-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPhotoUrl}
                      className="btn-brand px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0"
                    >
                      Appliquer
                    </button>
                  </div>
                )}

                {photoError && (
                  <p className="text-[11px] font-bold text-red-600">{photoError}</p>
                )}

                {/* Photos personnalisées déjà ajoutées par le restaurant (Storage + local) */}
                {allCustomPhotos.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-bold text-[var(--text-muted)] inline-flex items-center gap-1">
                      <Camera className="w-3 h-3" />
                      <span>Vos photos ajoutées ({allCustomPhotos.length})</span>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      {allCustomPhotos.map((url, idx) => (
                        <div key={`${url.slice(0, 32)}_${idx}`} className="relative group">
                          <button
                            type="button"
                            onClick={() => setImageUrl(url)}
                            className={`w-full rounded-xl overflow-hidden border-2 aspect-square block ${
                              imageUrl === url
                                ? 'border-[var(--brand-accent)] ring-2 ring-[var(--brand-accent-soft)]'
                                : 'border-transparent'
                            }`}
                          >
                            <img
                              src={url}
                              alt={`Photo perso ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeCustomPhoto(url)}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition shadow"
                            title="Retirer de vos photos"
                            aria-label="Retirer cette photo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Galerie rapide Foodi */}
                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-bold text-[var(--text-muted)]">
                    Ou choisir dans la galerie rapide Foodi
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {FOOD_GALLERY.map((g) => (
                      <button
                        key={g.url}
                        type="button"
                        onClick={() => setImageUrl(g.url)}
                        title={g.label}
                        className={`rounded-xl overflow-hidden border-2 aspect-square ${
                          imageUrl === g.url
                            ? 'border-[var(--brand-accent)] ring-2 ring-[var(--brand-accent-soft)]'
                            : 'border-transparent'
                        }`}
                      >
                        <img src={g.url} alt={g.label} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                />
                <span>Mettre en avant dans les plats populaires</span>
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-full btn-brand text-sm font-extrabold"
            >
              {editingId ? 'Enregistrer les modifications' : 'Ajouter au menu'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
