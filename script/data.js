/* =====================================================
   DATA.JS – Données simples et modifiables
   -----------------------------------------------------
   Objectif : centraliser les données pour que tu puisses
   modifier le site sans toucher au HTML complexe.

   CONTENU :
   - rolesMeta : métadonnées des rôles (code, nom lisible, couleur var CSS)
   - persons : liste des membres et leurs rôles (tableau de codes)
   - rules : règles structurées (titre + points + sousPoints)

   MODIFIER UN MEMBRE : ajoute un objet { name: 'Pseudo', roles:['M'] }
   AJOUTER UN ROLE : ajoute dans rolesMeta + utilise une variable CSS
   ===================================================== */

// 1. Métadonnées des rôles
const rolesMeta = [
  { code: 'F',  label: 'Fondateur',       colorVar: '--F'  },
  { code: 'CF', label: 'Co‑Fondateur',    colorVar: '--CF' },
  { code: 'A',  label: 'Administrateur',  colorVar: '--A'  },
  { code: 'GL', label: 'Gérant légal',    colorVar: '--GL' },
  { code: 'M',  label: 'Modérateur',      colorVar: '--M'  },
  { code: 'H',  label: 'Helper',          colorVar: '--H'  },
  { code: 'S',  label: 'Support',         colorVar: '--S'  },
];

// 2. Liste des membres (un membre peut avoir plusieurs rôles)
const persons = [
  { name: 'Crazy', roles: ['F'] },
  { name: 'ShiiiRo', roles: ['CF'] },
  { name: 'Limma', roles: ['A'] },
  { name: 'Jason Hayes', roles: ['A'] },
  { name: 'Louis👑', roles: ['GL','M'] },
  { name: 'youmeric.', roles: ['M'] },
  { name: 'Rayan', roles: ['M'] },
  { name: 'Arthur', roles: ['M'] },
  { name: 'Beny Steels', roles: ['M'] },
  { name: 'ⱤłŦ₳₦Ø.ⱠØɄVłɆⱤ', roles: ['H'] },
  { name: 'Zenox', roles: ['H'] },
  { name: 'Pietro', roles: ['H'] },
  { name: 'NAGE112FIVEM', roles: ['H'] },
  { name: 'Franco', roles: ['H'] },
  { name: 'Tom', roles: ['S'] },
  { name: 'Lorenzo Duhood', roles: ['S'] },
];

// 3. Règlement structuré
const rules = [
  {
    titre: 'Règles Générales',
    points: [
      'Respect : Le respect entre joueurs et envers le staff est obligatoire. Les propos racistes, homophobes, sexistes ou insultants sont interdits.',
      'Fair-Play : Pas de triche, glitch, duplication, exploitation de bugs ou utilisation de logiciels tiers.',
      'Comportement HRP : Le HRP (Hors RolePlay) doit être limité au minimum et jamais en vocal en jeu. Utilisez les canaux Discord ou /ooc pour ça.',
      'Streaming : Autorisé mais sans fuite d’informations confidentielles (staff, scripts internes).',
      'Double compte : Interdit sauf autorisation du staff.'
    ]
  },
  {
    titre: 'Règles RolePlay',
    points: [
      'Respect du RP : Vous devez jouer votre personnage en toutes circonstances (cohérence).',
      'PowerGaming : Interdit. Ne réalisez pas d’actions irréalistes ou impossibles dans la vraie vie.',
      'MetaGaming : Interdit. Ne pas utiliser d’informations obtenues hors RP (Discord, Stream).',
      'FearRP : Votre personnage doit craindre pour sa vie. Agissez comme dans la vraie vie.',
      'Value of Life : Protégez votre vie RP. Ne vous sacrifiez pas inutilement.',
      'New Life Rule (NLR) : Après une mort RP, vous oubliez la scène et ne revenez pas avant 15 minutes. Interdit de revenir pour se venger.'
    ]
  },
  {
    titre: 'Règles Légales (Civils & Policiers)',
    points: [
      'Respect des lois : Les civils doivent respecter le code pénal RP.',
      'Armes : Détention d’armes illégales sans licence est interdite pour civils.',
      'Véhicules : Interdiction de véhicules irréalistes ou non conformes RP.',
      'Police : Doit agir selon les procédures RP (pas d’abus de pouvoir, respect des temps de réaction).',
      'Prise d’otage : Maximum 4 preneurs et 6 otages avec raison RP valable.'
    ]
  },
  {
    titre: 'Règles Illégales',
    points: [
      'Braquages :',
      'Prise d’otage :',
      'Guerres de gangs :',
      'Kidnapping :'
    ],
    sousPoints: [
      [ // Braquages
        'Petite supérette : 2 braqueurs max.',
        'Banque Fleeca : 4 braqueurs max.',
        'Pacific Standard : 6 braqueurs max.',
        'Présence policière obligatoire selon barème (ex: 2 policiers min supérette).'
      ],
      [ // Prise d’otage
        'Interdite sans raison RP valable.',
        'Interdiction de tuer un otage sauf extrême nécessité.'
      ],
      [ // Guerres de gangs
        'Déclarer via le staff.',
        'Interdiction de fusillades sans motif RP.'
      ],
      [ // Kidnapping
        'Maximum 1 heure IRL.',
        'Interdit sans scénario logique.'
      ]
    ]
  },
  {
    titre: 'Règles Véhicules',
    points: [
      'Pas de véhicules de guerre (tanks, blindés, etc.).',
      'Pas de conduite irréaliste : drift abusif, contresens sans raison RP.',
      'Pas de respawn véhicule pour esquiver la police.',
      'Pas de vol de véhicules en zone safe.'
    ]
  },
  {
    titre: 'Zones & Safe Zones',
    points: [
      'Safe Zones :',
      'Event Zones : Respect strict des règles imposées par l’event.'
    ],
    sousPoints: [
      [
        'Commissariat',
        'Hôpital',
        'Auto-école',
        'Gouvernement',
        '(Interdiction de tirer, kidnapper ou commettre des délits dans ces zones)'
      ],
      []
    ]
  }
];

// 4. Tâches initiales (Kanban)
// status: 'todo' | 'doing' | 'done'
// members: tableau de noms correspondant à persons.name
const initialTasks = [
  { id: 't1', title: 'Recrutement illégaux', category: 'Gestion Illégal', status: 'todo', members: ['Louis👑','NAGE112FIVEM'] },
  { id: 't2', title: 'Recrutement patrons (Pôle Emploi)', category: 'Gestion Entreprises & Légal', status: 'todo', members: ['Beny Steels','ⱤłŦ₳₦Ø.ⱠØɄVłɆⱤ'] },
  { id: 't3', title: 'Gestion Tickets', category: 'Support & Tickets', status: 'todo', members: ['Lorenzo Duhood','Tom'] },
  { id: 't4', title: 'Création règlement légal / illégal', category: 'Règlementation', status: 'todo', members: ['Rayan','Pietro'] },
  { id: 't5', title: 'Création Organigramme', category: 'Création Organigramme', status: 'todo', members: ['Pietro'] },
];

// Export global simple (optionnel si tu veux utiliser modules plus tard)
window.APP_DATA = { rolesMeta, persons, rules, initialTasks };
