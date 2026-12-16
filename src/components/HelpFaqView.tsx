import React, { useMemo, useState } from 'react';
import {
  Bike,
  ChevronDown,
  Flame,
  HelpCircle,
  MessageCircle,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Wallet,
  X,
  Zap
} from 'lucide-react';
import { useFoodi } from '../context/FoodiContext';

interface HelpFaqViewProps {
  embeddedInModal?: boolean;
  onClose?: () => void;
  onStartDemo?: () => void;
  onNavigateTab?: (tab: string) => void;
}

const CLIENT_SATISFACTION_GALLERY = [
  {
    image: '/images/client-1.jpg',
    badge: '🌊 Payé par Wave',
    name: 'Fatou K. • Dakar',
    quote: '« Menu clair sur WhatsApp et plat servi brûlant en 15 minutes ! »'
  },
  {
    image: '/images/client-2.jpg',
    badge: '⚡ Livré en 14 min',
    name: 'Ibrahima S. • Plateau',
    quote: '« Mon Thiéboudienne et mon Bissap prêts avant même ma pause déjeuner. »'
  },
  {
    image: '/images/client-3.jpg',
    badge: '🟠 Orange Money 0%',
    name: 'Aminata & Moussa',
    quote: '« Zéro erreur sur les suppléments, on a commandé directement de la table. »'
  }
];

const OWNER_TESTIMONIALS = [
  {
    initials: 'AB',
    name: 'Cheffe Aïssatou Ba',
    restaurant: 'Le Palais du Thiéboudienne • Dakar',
    flag: '🇸🇳',
    city: 'Dakar',
    quote:
      "Avant Foodi, les coups de feu du midi étaient un enfer d'appels manqués et de messages WhatsApp éparpillés. Aujourd'hui, plus de 80 commandes passent en pilote automatique chaque midi, les paiements Wave arrivent directement sans intermédiaire, et nous gagnons 3h de concentration en cuisine chaque jour.",
    metricLeft: '+55% de volume de vente',
    metricRight: '3h gagnées par jour'
  },
  {
    initials: 'JB',
    name: 'Jean-Eudes Bamba',
    restaurant: "L'Atelier Braisé & Alloco • Cocody",
    flag: '🇨🇮',
    city: 'Abidjan',
    quote:
      "Les applications de livraison nous prélevaient près de 28% de commission par assiette, c'était intenable. Avec Foodi, nos clients commandent sur notre propre WhatsApp officiel et règlent en 1 clic par Orange Money et Wave à 0% de commission. Nos livreurs reçoivent l'adresse exacte et notre marge reste 100% dans notre poche.",
    metricLeft: '0 FCFA de commission',
    metricRight: '+42% de marge nette'
  },
  {
    initials: 'MD',
    name: 'Mamadou Oury Diallo',
    restaurant: 'Le Gourmet de Kipé & Fast-Food • Conakry',
    flag: '🇬🇳',
    city: 'Conakry',
    quote:
      "À Conakry, les coupures de réseau internet nous faisaient perdre des dizaines de commandes chaque week-end. Grâce au mode résilient 2G et aux relais SMS de Foodi, la cuisine continue de recevoir et d'imprimer les tickets sans interruption. Nous n'avons plus jamais raté une seule commande !",
    metricLeft: '100% commandes honorées',
    metricRight: 'Zéro commande perdue'
  }
];

const FAQ_ITEMS = [
  {
    id: 'faq-1',
    category: 'Clients & Commande',
    question: 'Mes clients doivent-ils télécharger une nouvelle application pour commander ?',
    answer:
      "Non, absolument pas. C'est la force de Foodi : vos clients scannent votre QR Code sur table ou ouvrent votre lien depuis WhatsApp / Instagram / Facebook, parcourent votre menu interactif avec photos et valident leur commande en moins de 15 secondes sans créer de compte ni télécharger la moindre application lourde."
  },
  {
    id: 'faq-2',
    category: 'Paiements 0%',
    question: 'Quels sont les frais et commissions sur les paiements Wave et Orange Money ?',
    answer:
      "Foodi applique une politique stricte de 0 % de commission sur l'ensemble de vos ventes. Dès que le client valide son panier, il règle directement par Wave, Orange Money ou Espèces vers votre propre compte. Vous encaissez 100 % de la valeur de vos plats, sans aucun prélèvement par assiette."
  },
  {
    id: 'faq-3',
    category: 'Hors-ligne 2G',
    question: 'Que se passe-t-il en cas de coupure de connexion internet dans mon restaurant ?',
    answer:
      "Foodi fonctionne en mode PWA hors-ligne et intègre un secours 2G / SMS. Même si la fibre ou la 4G coupe pendant le service du midi, vos prises de commandes au comptoir et tickets restent enregistrés localement sans perte et se synchronisent automatiquement dès le retour du réseau."
  },
  {
    id: 'faq-4',
    category: 'Mise en route',
    question: 'Combien de temps faut-il pour configurer et lancer mon restaurant sur Foodi ?',
    answer:
      "Moins de 5 minutes chrono ! Dès l'inscription, un catalogue de départ est pré-installé selon votre style de cuisine. Vous pouvez ajouter vos propres catégories, importer les photos de vos plats directement depuis votre téléphone, fixer vos prix en FCFA et imprimer vos QR Codes de table immédiatement."
  },
  {
    id: 'faq-5',
    category: 'Livreurs & GPS',
    question: "Comment fonctionne l'assignation et le suivi des livreurs ?",
    answer:
      "Vous définissez vos zones chaudes / localités (ex. Almadies, Plateau, Mermoz) et votre brigade de livreurs. Dès qu'une commande livraison arrive, Foodi assigne le livreur de la zone, lui ouvre son portail mobile (#/livreur) et permet au client comme au gérant de suivre la course en direct sur la carte GPS."
  },
  {
    id: 'faq-6',
    category: 'Abonnement',
    question: "L'essai gratuit de 14 jours est-il vraiment sans carte bancaire et sans engagement ?",
    answer:
      "Oui, à 100 %. Aucune carte bancaire ni caution n'est requise. Vous profitez de toutes les fonctionnalités de la formule Performance pendant 14 jours complets. À l'issue de l'essai, vous choisissez librement votre formule en FCFA (Solo, Performance ou Chaîne) par Mobile Money ou vous arrêtez sans aucun frais caché."
  },
  {
    id: 'faq-7',
    category: 'Gestion Quotidienne',
    question: 'Puis-je mettre un plat en rupture de stock ou planifier des réservations ?',
    answer:
      "Oui ! Dans l'onglet Menu & QR, un seul clic bascule un plat en « Rupture » et le grise immédiatement sur votre menu client QR Code. L'onglet Calendrier vous permet aussi de suivre votre chiffre d'affaires jour par jour et de planifier vos réservations de tables, commandes traiteur et approvisionnements."
  }
];

const QUICK_GUIDE_MODULES = [
  {
    icon: <QrCode className="w-4 h-4" />,
    title: '1. Menu QR & Photos',
    desc: 'Créez vos catégories, importez vos photos de plats et imprimez vos QR Codes par table.',
    tab: 'menu'
  },
  {
    icon: <Wallet className="w-4 h-4" />,
    title: '2. Caisse 0 % Commission',
    desc: 'Encaissez Wave, Orange Money et Espèces en 1 clic et suivez votre journal de tickets.',
    tab: 'caisse'
  },
  {
    icon: <Flame className="w-4 h-4" />,
    title: '3. Cuisine KDS Temps Réel',
    desc: 'Faites avancer chaque commande (Reçu → Préparation → Prêt) avec alerte WhatsApp client.',
    tab: 'kds'
  },
  {
    icon: <Bike className="w-4 h-4" />,
    title: '4. Livreurs & Suivi GPS',
    desc: 'Affectez vos livreurs par localité et suivez chaque livraison sur le radar GPS en direct.',
    tab: 'livraisons'
  }
];

export const HelpFaqView: React.FC<HelpFaqViewProps> = ({
  embeddedInModal = false,
  onClose,
  onStartDemo,
  onNavigateTab
}) => {
  const { currentRestaurant } = useFoodi();
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
  const [faqQuery, setFaqQuery] = useState('');

  const filteredFaq = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [faqQuery]);

  const supportMsg = encodeURIComponent(
    currentRestaurant
      ? `Bonjour Support Foodi ! Je suis sur l'espace « ${currentRestaurant.name} » (${currentRestaurant.city}) et j'ai besoin d'aide.`
      : "Bonjour Foodi ! Je découvre l'application web Foodi et j'aimerais poser une question."
  );
  const supportWhatsappUrl = `https://wa.me/221776347443?text=${supportMsg}`;

  return (
    <div className="space-y-6">
      {/* HERO EXPLICATIF : QU'EST-CE QUE FOODI ? */}
      <section
        className="rounded-[26px] p-5 sm:p-7 text-white relative overflow-hidden shadow-lg"
        style={{
          background: 'linear-gradient(135deg, #2E4036 0%, #1C2822 65%, #16201B 100%)'
        }}
      >
        <div
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #CC5833 0%, transparent 70%)' }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-extrabold uppercase tracking-wider text-[#FFD5C5]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Comprendre Foodi • Témoignages &amp; Support</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-snug">
              L&apos;application tout-en-un pensée pour les restaurants &amp; cuisines d&apos;Afrique de l&apos;Ouest.
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Foodi relie vos clients (QR Code sur table et WhatsApp), votre cuisine (écran KDS),
              votre caisse (Wave, Orange Money &amp; Espèces à <strong>0 % de commission</strong>)
              et vos livreurs par quartier — même quand la connexion internet faiblit.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onStartDemo && (
              <button
                type="button"
                onClick={onStartDemo}
                className="px-4 py-2.5 rounded-full bg-[#CC5833] hover:bg-[#B54926] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md transition"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Tester la démo (1 clic)</span>
              </button>
            )}
            <a
              href={supportWhatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md transition"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Support WhatsApp</span>
            </a>
            {embeddedInModal && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* 4 étapes rapides pour comprendre l'app */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          {QUICK_GUIDE_MODULES.map((m) => (
            <button
              key={m.title}
              type="button"
              onClick={() => onNavigateTab?.(m.tab)}
              disabled={!onNavigateTab}
              className={`text-left rounded-2xl p-3.5 bg-white/[0.07] border border-white/10 space-y-1.5 transition ${
                onNavigateTab ? 'hover:bg-white/[0.13] cursor-pointer' : 'cursor-default'
              }`}
            >
              <div className="w-8 h-8 rounded-xl bg-[#CC5833]/25 text-[#FFD5C5] flex items-center justify-center">
                {m.icon}
              </div>
              <div className="text-xs font-extrabold text-white">{m.title}</div>
              <p className="text-[11px] text-white/75 leading-relaxed">{m.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* SECTION 1 : SATISFACTION CLIENTS & TÉMOIGNAGES RESTAURATEURS */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span className="text-[10.5px] font-extrabold uppercase tracking-widest text-[var(--brand-accent)]">
              Retours d&apos;Expérience Vérifiés
            </span>
            <h3 className="text-base sm:text-lg font-extrabold mt-0.5">
              Des plats servis chauds, des restaurateurs sereins.
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-extrabold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Dakar • Abidjan • Conakry</span>
          </span>
        </div>

        {/* Galerie 3 photos clients (issues du premier design organique) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CLIENT_SATISFACTION_GALLERY.map((card) => (
            <article
              key={card.name}
              className="foodi-card rounded-[22px] overflow-hidden flex flex-col justify-between"
            >
              <div className="relative h-44 overflow-hidden bg-[var(--app-surface-soft)]">
                <img
                  src={card.image}
                  alt={card.name}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-[#111111]/80 backdrop-blur-md text-white text-[10px] font-bold border border-white/15">
                  {card.badge}
                </span>
              </div>
              <div className="p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">{card.name}</span>
                  <span className="text-amber-500 text-xs">★★★★★</span>
                </div>
                <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">
                  {card.quote}
                </p>
              </div>
            </article>
          ))}
        </div>

        {/* 3 Témoignages Restaurateurs */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {OWNER_TESTIMONIALS.map((t) => (
            <article
              key={t.name}
              className="foodi-card rounded-[22px] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-11 h-11 rounded-full flex items-center justify-center font-extrabold text-xs text-white shrink-0 shadow-sm"
                      style={{
                        background: 'linear-gradient(135deg, #2E4036 0%, #CC5833 100%)'
                      }}
                    >
                      {t.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold truncate">{t.name}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)] truncate">
                        {t.restaurant}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-[var(--brand-primary-soft)] text-[var(--brand-primary)] text-[10.5px] font-extrabold inline-flex items-center gap-1">
                      <span>{t.flag}</span>
                      <span>{t.city}</span>
                    </span>
                    <div className="text-amber-500 text-[10.5px] mt-0.5">★★★★★</div>
                  </div>
                </div>

                <blockquote className="text-xs text-[var(--text-secondary)] leading-relaxed italic">
                  « {t.quote} »
                </blockquote>
              </div>

              <div className="pt-3 border-t border-[var(--app-border)] flex items-center justify-between gap-2 text-[11px]">
                <span className="font-extrabold text-[var(--brand-accent)]">{t.metricLeft}</span>
                <span className="font-bold text-[var(--brand-primary)]">{t.metricRight}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION 2 : FAQ INTERACTIVE EN ACCORDÉON + RECHERCHE */}
      <section className="foodi-card rounded-[24px] p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[10.5px] font-extrabold uppercase tracking-widest text-[var(--brand-accent)]">
              Questions Fréquentes (FAQ)
            </span>
            <h3 className="text-base sm:text-lg font-extrabold flex items-center gap-2 mt-0.5">
              <HelpCircle className="w-5 h-5 text-[var(--brand-primary)]" />
              <span>Tout ce que vous devez savoir sur Foodi</span>
            </h3>
          </div>

          <div className="flex items-center gap-2 px-3.5 py-2 rounded-full foodi-soft border border-[var(--app-border)] w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            <input
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="Rechercher une question..."
              className="w-full bg-transparent text-xs outline-none"
            />
            {faqQuery && (
              <button
                type="button"
                onClick={() => setFaqQuery('')}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Effacer recherche FAQ"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredFaq.length === 0 ? (
            <div className="text-xs text-[var(--text-muted)] text-center py-6 foodi-soft rounded-2xl">
              Aucune question ne correspond à « {faqQuery} ». Posez-nous directement votre question
              sur WhatsApp ci-dessous !
            </div>
          ) : (
            filteredFaq.map((item) => {
              const isOpen = openFaqId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border transition overflow-hidden ${
                    isOpen
                      ? 'border-[var(--brand-primary)] bg-[var(--app-surface-soft)]/70'
                      : 'border-[var(--app-border)] bg-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    aria-expanded={isOpen}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-[var(--brand-accent)]">
                        {item.category}
                      </span>
                      <div className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
                        {item.question}
                      </div>
                    </div>
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform ${
                        isOpen
                          ? 'bg-[var(--brand-primary)] text-white rotate-180'
                          : 'foodi-soft text-[var(--text-secondary)]'
                      }`}
                    >
                      <ChevronDown className="w-4 h-4" />
                    </span>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 border-t border-[var(--app-border)] text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* BANDEAU SUPPORT HUMAIN WHATSAPP */}
      <section className="rounded-[24px] p-5 bg-[#18181B] text-white flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Support Humain 7j/7 • Système Opérationnel</span>
          </div>
          <h4 className="text-sm sm:text-base font-extrabold">
            Besoin d&apos;aide pour configurer votre menu, vos QR Codes ou vos livreurs ?
          </h4>
          <p className="text-xs text-white/75">
            Notre équipe Foodi vous accompagne en direct sur WhatsApp au{' '}
            <strong className="text-white">+221 77 634 74 43</strong>.
          </p>
        </div>

        <a
          href={supportWhatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-5 py-3 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg transition shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Écrire au Support WhatsApp</span>
        </a>
      </section>
    </div>
  );
};
