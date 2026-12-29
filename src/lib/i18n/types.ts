import type { HeroClass, HeroTitle } from "@/shared/constants/hero-identity";
import type { AdaptiveTranslations } from "./adaptive.types";
import type { DuelTranslations } from "./duel.types";
import type { TutorTranslations } from "./tutor.types";

export type Locale = "en" | "fr" | "ar";

export type TranslationKeys = {
  // Meta
  // Common
  common: {
    backToHall: string;
    back: string;
    /** Accessible label for DifficultyStars — {n}/{max} placeholders. */
    difficulty: string;
    loading: string;
    retry: string;
    home: string;
    skipToContent: string;
    close: string;
    continue: string;
    completed: string;
    leaderboard: string;
    signIn: string;
    signUp: string;
  };
  // 404 / Error
  errors: {
    notFoundTitle: string;
    notFoundDesc: string;
    notFoundAction: string;
    errorTitle: string;
    errorFallback: string;
    /** Route-level load failures (public tier included) — étude 14, R-6. */
    subjectLoadFailed: string;
    programmeLoadFailed: string;
    parcoursLoadFailed: string;
    parcoursNotFound: string;
    chapterLoadFailed: string;
    extrasLoadFailed: string;
    sessionStartFailed: string;
    /** Jeton refusé même après rafraîchissement : il faut se reconnecter. */
    sessionExpired: string;
    /** L'appel a échoué faute de réseau (étude 38, R-15). */
    offline: string;
    /** Le serveur a refusé : trop d'appels en une minute (code `RATE_LIMITED`). */
    rateLimited: string;
  };
  /** L'état du réseau, dit dans les deux coquilles — sans pronom (étude 38, R-12). */
  offline: {
    banner: string;
    pendingOne: string;
    /** `{n}` = le nombre de missions en file d'envoi (≥ 2). */
    pendingMany: string;
    waiting: string;
    waitingDesc: string;
  };
  // Auth screen (login / signup)
  auth: {
    titleSignup: string;
    titleLogin: string;
    subtitleSignup: string;
    subtitleLogin: string;
    googleCta: string;
    sessionRemembered: string;
    or: string;
    roleLabel: string;
    roleStudent: string;
    roleParent: string;
    heroNameLabel: string;
    allianceCodeLabel: string;
    allianceCodeHint: string;
    emailLabel: string;
    passwordLabel: string;
    submitSignup: string;
    submitLogin: string;
    hasAccountPrompt: string;
    noAccountPrompt: string;
    switchToSignup: string;
    toastSignupSuccess: string;
    toastLoginSuccess: string;
    toastLinked: string;
    allianceLinkFailed: string;
    googleNotConfigured: string;
    googleFailed: string;
    // Error messages (friendlyAuthError + form validation)
    passwordTooShort: string;
    errorInvalidLogin: string;
    errorEmailNotConfirmed: string;
    errorAccountExists: string;
    errorAccountExistsSignup: string;
    errorMailerDown: string;
    errorRateLimit: string;
    errorSignupDisabled: string;
    errorGeneric: string;
    oauthErrorPrefix: string;
    googleCallbackIncomplete: string;
    // Email-confirmation interstitial
    emailSentTitle: string;
    emailSentBody1: string;
    emailSentBody2: string;
    emailSentSpam: string;
    emailSentEdit: string;
    emailSentResend: string;
    emailSentResendWait: string;
    emailSentResendDone: string;
    // Password reset (étude 15 lot 9) — forgot-password request + /auth/reset
    forgotCta: string;
    forgotTitle: string;
    forgotSubtitle: string;
    forgotSubmit: string;
    forgotBack: string;
    forgotSentTitle: string;
    forgotSentBody: string;
    forgotSentSpam: string;
    resetTitle: string;
    resetSubtitle: string;
    resetPasswordLabel: string;
    resetSubmit: string;
    resetSuccess: string;
    resetInvalidTitle: string;
    resetInvalidBody: string;
    resetRequestNew: string;
    resetError: string;
    resetChecking: string;
  };
  // Dashboard
  dashboard: {
    title: string;
    heroClass: string;
    days: string;
    day: string;
    longestStreak: string;
    levelLabel: string;
    noQuestTarget: string;
    xpProgress: string;
    dailyGoalLabel: string;
    dailyGoalReached: string;
    dailyGoalRemaining: string;
    dailyGoalChoose: string;
    dailyGoalChooseHint: string;
    dailyGoalAlreadySet: string;
    dailyGoalSaved: string;
    dailyMissionsDone: string;
    dailyMissionsDoneDesc: string;
    weekTab: string;
    allTimeTab: string;
    weeklyRecapTitle: string;
    weeklyRecapEmpty: string;
    /** Étude 34 — « {stars} étoiles · {seals} sceaux cette semaine ». Sans récompense. */
    weeklyRecapStars: string;
    weeklyRecapXp: string;
    weeklyRecapMissions: string;
    weeklyRecapAccuracy: string;
    weeklyRecapDays: string;
    weeklyRecapVsLast: string;
    weeklyRecapBadges: string;
    weeklyRecapLeague: string;
    podiumTitle: string;
    podiumRank: string;
    podiumCoins: string;
    podiumClose: string;
    consecutiveDays: string;
    quoteLabel: string;
    streakLostTitle: string;
    streakLostDesc: string;
    streakRecover: string;
    retryTitle: string;
    /**
     * Rangs 2 et 4 de é30 (amendement C, #870) — « remonter à la cause » et « consolider ».
     * R-14 : chaque action arrive AVEC SA RAISON en langage élève. Aucun de ces libellés ne
     * nomme un état de croyance (« lacune », « fragile ») ni un pourcentage : D-1 réserve ces
     * grandeurs à la console d'admin, et un enfant n'a pas à lire un diagnostic sur lui-même.
     */
    remediateOverline: string;
    remediateTitle: string;
    strengthenOverline: string;
    strengthenTitle: string;
    /** Étude 22 R-31 — bande focus, priorité 1 (révision due). */
    reviewOverline: string;
    /** Bande focus — la prochaine étape du programme du jour (commande du 2026-11-22). */
    studyOverline: string;
    studyTitle: string;
    /** Titre de l'écran « Mon bilan » (onglet du navigateur). */
    studyReportTitle: string;
    /** Étude 22 R-4 — bannière de rentrée (proposée, jamais imposée). */
    backToSchool: {
      title: string;
      body: string;
      cta: string;
      ctaSection: string;
      stay: string;
    };
    /** Étude 22 R-17 — passerelle vers la classe précédente. */
    reviseGateway: string;
    reviseGatewayHint: string;
    changeClass: string;
    changeClassHint: string;
    reviewTitle: string;
    /**
     * Étude 04 A1.1 — « Révision du jour ». La raison a trois formes parce que le retard se
     * dit différemment à 0, 1 et n jours ; `{chapter}` et `{n}` sont substitués côté client
     * (le serveur ne renvoie que des faits, jamais une phrase).
     */
    dailyPlanEmpty: string;
    dailyPlanReason: string;
    dailyPlanReasonOneDay: string;
    dailyPlanReasonToday: string;
    dailyPlanWeak: string;
    dailyPlanCta: string;
    // Carte de compétences (étude 07, lot 4)
    // « Tes points faibles » (étude 04 lot A2.1) — l'erreur NOMMÉE, à côté de la
    // carte de compétences qui dit, elle, où ça coince en pourcentage.
    weakSpotsTitle: string;
    weakSpotsSubtitle: string;
    /** `{n}` = le nombre d'occurrences. */
    weakSpotOccurrences: string;
    weakSpotTrendImproving: string;
    weakSpotTrendWorsening: string;
    weakSpotTrendStable: string;
    weakSpotCourseCta: string;
    competencyTitle: string;
    competencyEmpty: string;
    competencyEvaluating: string;
    competencyTrendDown: string;
    competencyBlockersTitle: string;
    competencyBlockersTitleGeneric: string;
    competencyTrainCta: string;
    continueLabel: string;
    dungeonDesc: string;
    dailyQuests: string;
    weeklyQuests: string;
    // Raw daily-objective / weekly-quest type codes → student-facing labels.
    objectiveTypes: Record<string, string>;
    questTypes: Record<string, string>;
    dailyEmpty: string;
    weeklyEmpty: string;
    /** Intertitres des trois zones du tableau de bord (levier 04). */
    zoneToday: string;
    zoneProgress: string;
    zoneExplore: string;
    pathsTitle: string;
    boutiqueTitle: string;
    boutiqueSubtitle: string;
    boutiqueCard: string;
    boutiqueCardDesc: string;
    discoverTitle: string;
    discoverDesc: string;
    notAttempted: string;
    failedLoad: string;
    failedLoadDesc: string;
    // Badges & Academy Shop (dashboard sections)
    badgesTitle: string;
    badgeTag: string;
    badgeDefaultReason: string;
    badgeEarnedOn: string;
    badgesEmpty: string;
    /**
     * é31 lot 7 (R-22) — un palier sans sa ligne ne compile pas : la colonne
     * portait du français, rendu tel quel dans les trois langues. Ces clés
     * restent APP-WIDE (l'en-tête du tableau de bord n'est pas paresseux),
     * contrairement aux libellés de badges partis dans `badges/`.
     */
    heroClasses: Record<HeroClass, string>;
    heroTitles: Record<HeroTitle, string>;
    avatarTierLabel: string;
    shopTitle: string;
    shopDefaultDesc: string;
    shopEquipped: string;
    shopOwned: string;
    shopInStock: string;
    shopBuy: string;
    shopEquip: string;
    shopActivate: string;
    armedPassive: string;
    armedQuest: string;
    /** é31 lot 7 — `frame` et `title` : les deux cosmétiques qui donnent un puits aux pièces. */
    itemTypes: {
      skin: string;
      potion: string;
      booster: string;
      shield: string;
      frame: string;
      title: string;
    };
    rarities: { common: string; rare: string; epic: string; legendary: string };
    radarTitle: string;
    radarCaption: string;
    inventoryTitle: string;
    inventoryEmpty: string;
    // Shop / streak action toasts
    purchaseSuccess: string;
    purchaseFailed: string;
    equipSuccess: string;
    equipFailed: string;
    itemArmedPassive: string;
    itemArmedQuest: string;
    activationFailed: string;
    streakRecovered: string;
    recoveryFailed: string;
    familyGoalTitle: string;
    familyGoalProgress: string;
    familyGoalProgressDaily: string;
    familyGoalReached: string;
    familyGoalHint: string;
    welcomeBack: string;
    firstRunWelcome: string;
    resumeSubtitle: string;
  };
  // Quest
  quest: {
    title: string;
    preparing: string;
    leaveQuest: string;
    bossFight: string;
    bossHp: string;
    bossStrike: string;
    bossRankCritical: string;
    bossRankFast: string;
    bossRankSteady: string;
    bossResultHp: string;
    bossSpeedBonus: string;
    bossRankHint: string;
    questionOf: string;
    feedbackMsg: string;
    selectedAnswer: string;
    nextQuestion: string;
    finishQuest: string;
    bossAttack: string;
    bossFinalBlow: string;
    keyboardHint: string;
    victoryTitle: string;
    niceTriTitle: string;
    xpLabel: string;
    coinsLabel: string;
    levelLabel: string;
    streakLabel: string;
    badgesUnlocked: string;
    retryShieldUsed: string;
    revealHint: string;
    hintRevealed: string;
    noHintsLeft: string;
    hintUnavailable: string;
    hintUseInQuest: string;
    replayQuest: string;
    nextQuest: string;
    backToSubject: string;
    questReview: string;
    passed: string;
    needsWork: string;
    yourAnswer: string;
    correctAnswer: string;
    /** Étude 04 lot A1.2b — titre du bloc de correction riche, à l'échec seulement. */
    reviewMistakeTitle: string;
    /** Étude 04 lot A1.2b — lien vers le cours du chapitre (D-A1.2-4). */
    reviewCourseCta: string;
    /** Étude 04 A12 — geste « m'entraîner » sur la compétence mise en défaut. */
    reviewTrainCta: string;
    resultScore: string;
    serverValidatedTime: string;
    timeSpent: string;
    /** `{needed}` bonnes réponses sur `{total}` : des nombres, qu'un enfant compte. */
    quizContract: string;
    questionN: string;
    potionXpApplied: string;
    potionCoinsApplied: string;
    // Recall mode (étude 17) — UI-locale strings (the content-language player
    // labels live in buildQuestLabels). Result badge, classic-100% unlock
    // celebration + CTA, and the subject-hub chip.
    recallBadge: string;
    recallUnlockedTitle: string;
    recallUnlockedBody: string;
    recallPlay: string;
    recallChip: string;
    recallLockedHint: string;
    recallLockedHintAnon: string;
    /**
     * Accès de test (compte admin, 2026-09-05) : intitulé du navigateur de
     * questions, qui laisse ouvrir n'importe quelle question de la mission.
     */
    unrestrictedNav: string;
    // Filet de sauvegarde : ce que voit l'élève quand sa soumission n'est
    // pas encore passée. Voir `quest-save-status.tsx`.
    savePending: string;
    saveDone: string;
    /**
     * Une partie reprise après un rechargement : ses réponses déjà corrigées sont
     * définitives (migration 20260929120000). Voir `useQuestDraftRestore`.
     */
    revealedKept: string;
  };
  // Level up
  levelUp: {
    title: string;
    tapContinue: string;
  };
  // Examen blanc (étude 02)
  exam: {
    title: string;
    subtitle: string;
    none: string;
    /** Intertitre du groupe des concours blancs multi-matières, au-dessus des épreuves par matière. */
    groupMixed: string;
    loading: string;
    notFound: string;
    back: string;
    duration: string;
    papers: string;
    maxPoints: string;
    startRanked: string;
    startPractice: string;
    resume: string;
    done: string;
    noHelp: string;
    byPaper: string;
    coefficient: string;
    questionOf: string;
    previous: string;
    next: string;
    answered: string;
    saving: string;
    saveFailed: string;
    submit: string;
    resultTitle: string;
    scoreOn20: string;
    scorePoints: string;
    rewards: string;
    practiceNoRank: string;
    percentile: string;
    percentilePending: string;
    review: string;
    yourAnswer: string;
    correctAnswer: string;
    noAnswer: string;
    retryPractice: string;
  };
  // Dungeon
  dungeon: {
    heroesHall: string;
    title: string;
    desc: string;
    /** Étude 22 R-25/R-30 — d'où vient le pool servi par l'arène. */
    poolGrade: string;
    poolCycle: string;
    poolAll: string;
    xpPerFloor: string;
    coinsPerFloors: string;
    life: string;
    enterDungeon: string;
    collapsed: string;
    fellAt: string;
    fatalQuestion: string;
    yourAnswer: string;
    correctAnswer: string;
    floors: string;
    xp: string;
    coins: string;
    correct: string;
    backToHall: string;
    retryDungeon: string;
    descending: string;
    leaveDungeon: string;
    leaveTitle: string;
    leaveBody: string;
    leaveConfirm: string;
    leaveCancel: string;
    floor: string;
    oneHp: string;
    warning: string;
    validate: string;
    correctMsg: string;
    wrongMsg: string;
    depth: string;
    // Run lifecycle error toasts
    errorSavingRun: string;
    noMoreQuestions: string;
    failedLoadQuestions: string;
    failedStartRun: string;
    failedValidateAnswer: string;
    loadAccessError: string;
    locked: string;
    dailyLimitReached: string;
    levelLocked: string;
    prereqLocked: string;
    subjectsStarted: string;
    chaptersStarted: string;
    keepTraining: string;
    runsToday: string;
  };
  // Duels 1v1 (étude 05) — keys in ./duel.types.ts (keeps this file under max-lines).
  duel: DuelTranslations;

  // Tuteur « El Ostedh » (étude 11 lot 1) — clés dans ./tutor.types.ts.
  tutor: TutorTranslations;
  /** Tuteur déterministe (étude 30 lot 3) : les états, les zones, la frontière. */
  adaptive: AdaptiveTranslations;
  // Subscription / premium
  subscription: {
    premiumTitle: string;
    premiumDesc: string;
    contactTitle: string;
    statusActive: string;
    statusInactive: string;
    none: string;
    perpetual: string;
    colUser: string;
    colStatus: string;
    colParcours: string;
    colSource: string;
    colExpires: string;
    colActions: string;
    // Entitlement sources
    purchase: string;
    beta: string;
    gift: string;
    family: string;
    adminTitle: string;
    adminDesc: string;
    accessDenied: string;
    grantTitle: string;
    grantUserId: string;
    grantUserIdPlaceholder: string;
    grantParcours: string;
    grantSource: string;
    grantMonths: string;
    grantMonthsPlaceholder: string;
    grant: string;
    revoke: string;
    granted: string;
    revoked: string;
    entitlementsEmpty: string;
    updateError: string;
  };
  // Beta tester free premium access
  betaAccess: {
    cta: string;
    title: string;
    desc: string;
    nameLabel: string;
    emailLabel: string;
    motivationLabel: string;
    motivationPlaceholder: string;
    submit: string;
    submitting: string;
    sentTitle: string;
    sentDesc: string;
    statusLabel: string;
    statusPending: string;
    statusApproved: string;
    statusRejected: string;
    pendingDesc: string;
    approvedDesc: string;
    rejectedDesc: string;
    cancel: string;
    error: string;
    adminTitle: string;
    adminDesc: string;
    pendingCount: string;
    empty: string;
    colName: string;
    colEmail: string;
    colMotivation: string;
    colDate: string;
    colStatus: string;
    colActions: string;
    approve: string;
    reject: string;
    approveOk: string;
    rejectOk: string;
    reviewError: string;
  };
  // Content error reports ("Signaler une erreur")
  contentReport: {
    cta: string;
    label: string;
    placeholder: string;
    send: string;
    cancel: string;
    sent: string;
    error: string;
    adminTitle: string;
    adminDesc: string;
    openCount: string;
    empty: string;
    unknownExercise: string;
    reportCount: string;
    viewContent: string;
    statusOpen: string;
    statusResolved: string;
    statusDismissed: string;
    resolve: string;
    dismiss: string;
    updated: string;
    updateError: string;
  };
  // Beta badge ("phase de test")
  betaBanner: {
    badge: string;
    tooltip: string;
  };
  // Bug reports ("Signaler un bug")
  bugReport: {
    launcherLabel: string;
    title: string;
    desc: string;
    label: string;
    placeholder: string;
    send: string;
    cancel: string;
    sent: string;
    error: string;
    adminTitle: string;
    adminDesc: string;
    openCount: string;
    empty: string;
    unknownPage: string;
    statusOpen: string;
    statusResolved: string;
    statusDismissed: string;
    resolve: string;
    dismiss: string;
    updated: string;
    updateError: string;
  };
  // Push notifications (enable card)
  pushNotifications: {
    cardTitle: string;
    cardDesc: string;
    /** Étude 40, lot 2 — le refus de la carte d'après-victoire (R-6). */
    later: string;
    enable: string;
    enabling: string;
    enabled: string;
    disable: string;
    blocked: string;
    errorGeneric: string;
  };
  // Layout
  layout: {
    heroesHall: string;
    parcours: string;
    themes: string;
    dungeon: string;
    arena: string;
    ranking: string;
    parentReport: string;
    admin: string;
    subscriptions: string;
    betaRequests: string;
    contentReports: string;
    bugReports: string;
    parcoursInterest: string;
    economy: string;
    engagement: string;
    console: string;
    signOut: string;
    logoutToast: string;
    /** Le bouton « Aide » des deux en-têtes — ouvre le guide intégré (`guide.*`). */
    help: string;
  };
  // Theme picker (visual skin)
  theme: {
    label: string;
    reference: string;
    dark: string;
  };
  // Sound & music controls
  sound: {
    label: string;
    effects: string;
    music: string;
    enable: string;
    disable: string;
  };
  settings: {
    title: string;
    subtitle: string;
    menuAria: string;
    quickTitle: string;
    allSettings: string;
    accountTitle: string;
    accountDesc: string;
    email: string;
    pseudoAction: string;
    pseudoSave: string;
    pseudoCancel: string;
    pseudoSaved: string;
    pseudoError: string;
    pseudoRule: string;
    avatar: string;
    avatarAction: string;
    allianceCode: string;
    allianceCopy: string;
    allianceCopied: string;
    allianceHint: string;
    password: string;
    passwordAction: string;
    passwordSent: string;
    passwordError: string;
    parcoursTitle: string;
    parcoursDesc: string;
    parcoursCurrent: string;
    parcoursNone: string;
    parcoursChange: string;
    displayTitle: string;
    languageLabel: string;
    displayDesc: string;
    soundTitle: string;
    soundDesc: string;
    helpTitle: string;
    helpDesc: string;
    helpTerms: string;
    helpPrivacy: string;
    exportTitle: string;
    exportDesc: string;
    exportRowLabel: string;
    exportAction: string;
    exportBusy: string;
    exportDone: string;
    exportEmpty: string;
    exportError: string;
    dangerTitle: string;
    dangerDesc: string;
    deleteAccount: string;
    deleteRowLabel: string;
    deleteDialogTitle: string;
    deleteDialogWhat: string;
    deleteDialogWhatParent: string;
    deleteDialogFinal: string;
    deleteConfirmLabel: string;
    deleteCancel: string;
    deleteConfirm: string;
    deleteBusy: string;
    deleteDone: string;
    deleteErrors: {
      email_mismatch: string;
      generic: string;
    };
  };
  adminHub: {
    title: string;
    subtitle: string;
  };
  // Encouraging combo / streak micro-messages
  encouragement: {
    combo: string;
    nice: string;
    onFire: string;
    unstoppable: string;
    legendary: string;
  };
  // Adventure path / journey map
  parcours: {
    worldTitle: string;
    worldSubtitle: string;
    level: string;
    xpToNext: string;
    maxLevel: string;
    start: string;
    continueLabel: string;
    review: string;
    /** Badge du nœud « recommandé » sur la carte (étude 22, R-11). */
    nodeNext: string;
    /**
     * Ce que le sous-libellé d'un nœud veut dire (étude 34, R-9). La carte remplace le
     * pourcentage par le SCEAU et le compte de chapitres prêts pour le suivant ; sans cette
     * légende, « ⭐⭐ · 14/20 » se lirait comme une note.
     */
    sealLegend: string;
    /** Nom accessible d'un nœud scellé — `{subject}`, `{stars}`, `{ready}`, `{total}`. */
    nodeSealAria: string;
    done: string;
    current: string;
    xpToEarn: string;
    chapters: string;
    backToMap: string;
    empty: string;
  };
  // Explorer parcours hub (/themes route)
  explorer: {
    heading: string;
    subtitle: string;
    concoursTitle: string;
    libreTitle: string;
    unlocked: string;
    comingSoon: string;
    switching: string;
    switchError: string;
    failedLoad: string;
    empty: string;
  };
  // Onboarding (intent + parcours pick)
  onboarding: {
    intentTitle: string;
    intentSubtitle: string;
    concoursTitle: string;
    concoursDesc: string;
    exploreTitle: string;
    exploreDesc: string;
    parcoursTitleConcours: string;
    parcoursTitleLibre: string;
    parcoursSubtitleConcours: string;
    parcoursSubtitleLibre: string;
    saving: string;
    saveError: string;
    // Onboarding v2 (étude 15 lot 10)
    promise: string;
    later: string;
    chooseAnyway: string;
    celebrateTitle: string;
    celebrateDesc: string;
    celebrateSoonTitle: string;
    celebrateSoonDesc: string;
    celebrateExtrasCta: string;
    celebrateDashboardCta: string;
    /** é39 US-6 — « ou commence par ton test de niveau ». Ici, pas dans `i18n-placement` : la
     * route exporte `CelebrationStep`, donc ses imports restent dans le chunk index. */
    celebratePlacementCta: string;
    welcomeCoins: string;
    welcomeFirstQuestCta: string;
    // Étude 38, lot 2 — la carte de classe de la quête (R-5). `{parcours}`.
    quickPickTitle: string;
    quickPickCta: string;
    quickPickLater: string;
  };
  // School cycle group labels (programme scolaire)
  cycles: {
    primaire: string;
    college: string;
    secondaire: string;
  };
  // Lycée year → section drill-down (étude 16 D-5/R-2) — shared by the
  // onboarding picker and the public catalogue. {n} placeholders.
  lycee: {
    year2: string;
    year3: string;
    yearBac: string;
    /** "{n} sections" */
    sections: string;
    /** "{n} disponibles" */
    available: string;
    pickSection: string;
  };
  // Interest votes on coming-soon parcours (+ admin ranking)
  parcoursInterest: {
    cta: string;
    interested: string;
    count: string;
    underConstruction: string;
    toggleError: string;
    loadError: string;
    adminTitle: string;
    adminDesc: string;
    colProgram: string;
    colInterest: string;
    empty: string;
  };
  // "Découvrir" hub (circular catalogue of the 5 root programs)
  discover: {
    heading: string;
    subtitle: string;
    center: string;
    enter: string;
    back: string;
    families: {
      tunisien: string;
      langues: string;
      culture: string;
      cerveau: string;
      ib: string;
    };
    langShort: {
      anglais: string;
      francais: string;
      arabe: string;
    };
    hintClasses: string;
    hintLanguages: string;
    hintSoon: string;
    hintExplore: string;
    // Category page (one dedicated page per root program)
    backToPrograms: string;
    start: string;
    comingSoonTitle: string;
    comingSoonDesc: string;
    familyDesc: {
      tunisien: string;
      langues: string;
      culture: string;
      cerveau: string;
      ib: string;
    };
  };
  // Leaderboard page chrome
  arena: {
    title: string;
    subtitle: string;
    dungeonReward: string;
    duelReward: string;
    rankingDesc: string;
    rankingReward: string;
  };
  leaderboard: {
    titleGradient: string;
    titleRest: string;
    globalTab: string;
    /** Étude 22 R-23 — cohorte de classe. */
    myClassTab: string;
    subtitleMyClass: string;
    myClassEmptyTitle: string;
    myClassEmptyDesc: string;
    subtitleGlobal: string;
    subtitleSubject: string;
    loading: string;
    youChip: string;
    lvl: string;
    coldStartTitle: string;
    coldStartDesc: string;
    coldStartCta: string;
    emptySubject: string;
  };
  // Playful explainability hover hints
  explain: {
    xp: string;
    level: string;
    streak: string;
    coins: string;
    heroClass: string;
    questResultXp: string;
    questResultScore: string;
    lockedChapter: string;
  };
  // Mode IA « à la clé de la famille » (étude 29). Registre PARENT (vouvoiement,
  // é15) : la section vit dans les Réglages, et son lecteur est celui qui engage
  // de l'argent. Aucune de ces chaînes ne dit « premium », « abonnement » ni
  // « payant » — la famille ne paie pas l'app, elle paie son fournisseur (D-12).
  ai: {
    sectionTitle: string;
    sectionDesc: string;
    unavailable: string;
    stateNone: string;
    stateActive: string;
    stateInvalid: string;
    stateUnverified: string;
    keyMasked: string;
    lastVerified: string;
    attach: string;
    replace: string;
    revoke: string;
    revokeTitle: string;
    revokeBody: string;
    revokeAtProvider: string;
    revokeCancel: string;
    revokeConfirm: string;
    revoked: string;
    provider: string;
    providerAnthropic: string;
    providerHint: string;
    providerCompatible: string;
    baseUrl: string;
    baseUrlHint: string;
    localModelWarning: string;
    modelFast: string;
    modelRich: string;
    modelCurated: string;
    modelFree: string;
    /**
     * Changer de modèle SANS recoller la clé (2026-08-28). R-4 rend une clé
     * enregistrée irrécupérable : sans ce bloc, corriger un identifiant de
     * modèle imposait de ressaisir la clé entière.
     */
    modelsTitle: string;
    modelsHint: string;
    modelsSave: string;
    modelsSaved: string;
    keyLabel: string;
    keyHint: string;
    dailyBudget: string;
    monthlyBudget: string;
    budgetHint: string;
    dailyReference: string;
    spendRefShort: string;
    monthlyReference: string;
    budgetReferenceHint: string;
    limitsTitle: string;
    limitsOnHint: string;
    limitsOffHint: string;
    estimateNotice: string;
    pricesAsOf: string;
    doubleSolve: string;
    doubleSolveHint: string;
    doubleSolveWarning: string;
    consentTitle: string;
    consentSent: string;
    consentNotSent: string;
    consentShared: string;
    consentProvider: string;
    consentMoney: string;
    consentAccept: string;
    adultTitle: string;
    adultConfirm: string;
    save: string;
    saving: string;
    saved: string;
    cancel: string;
    prefsSaved: string;
    studentsTitle: string;
    studentsDesc: string;
    studentSelf: string;
    studentNone: string;
    studentEnabled: string;
    energyMax: string;
    energyToday: string;
    featExplain: string;
    featReformulate: string;
    featChat: string;
    featCheck: string;
    featForge: string;
    featExerciseGen: string;
    featDigestStudent: string;
    featDigestParent: string;
    featVerify: string;
    featForgeSolve: string;
    featOpenAnswer: string;
    errForgeOutputRejected: string;
    errForgeFailed: string;
    errNotLinked: string;
    errNoCredential: string;
    errEnergyCap: string;
    forgeTitle: string;
    forgeDesc: string;
    launcherLabel: string;
    launcherTitle: string;
    launcherDesc: string;
    launcherLockedDesc: string;
    launcherChat: string;
    launcherChatDesc: string;
    launcherForge: string;
    launcherForgeDesc: string;
    launcherEntryLocked: string;
    launcherGo: string;
    launcherInvite: string;
    launcherInviteCta: string;
    forgeChapter: string;
    forgeChapterPlaceholder: string;
    forgeNoChapter: string;
    forgeBrowseParcours: string;
    forgeSize: string;
    forgeDifficulty: string;
    forgeStart: string;
    forgeWorking: string;
    forgeQuota: string;
    forgeNoQuiz: string;
    forgePlay: string;
    forgeExpires: string;
    forgeUnverified: string;
    forgeUnverifiedWhy: string;
    forgeNoReward: string;
    forgeQuestion: string;
    forgeValidate: string;
    forgeNext: string;
    forgeFinish: string;
    forgeScore: string;
    forgeReplay: string;
    forgeBack: string;
    errForgeQuota: string;
    errForgeNoQuorum: string;
    errForgeNotFound: string;
    errForgeExpired: string;
    errForgeNoContext: string;
    spendTitle: string;
    spendToday: string;
    spendMonth: string;
    spendCalls: string;
    spendByFeature: string;
    spendByStudent: string;
    spendByModel: string;
    spendRecent: string;
    spendNone: string;
    adviceTitle: string;
    adviceBody: string;
    adviceSuggest: string;
    feedbackUp: string;
    feedbackDown: string;
    feedbackSent: string;
    adminTitle: string;
    adminDesc: string;
    adminGlobal: string;
    adminFamilies: string;
    adminSuspended: string;
    adminStudents: string;
    adminCalls: string;
    adminQuality: string;
    adminPlatform: string;
    adminDenied: string;
    errKeyInvalid: string;
    errModelUnknown: string;
    errCreditExhausted: string;
    errRateLimited: string;
    errProviderDown: string;
    errHostNotAllowed: string;
    errBudgetReached: string;
    errModeOff: string;
    errGeneric: string;
  };
  // Public « Référence » register (chantier C8): landing, catalogue, level page,
  // course reader, subject hub, anonymous practice + shared public chrome.
  public: {
    header: {
      navAria: string;
      programme: string;
      extras: string;
      /** L'entrée du test de niveau (étude 39) — app-wide, l'en-tête n'étant pas paresseux. */
      placement: string;
      parentTracking: string;
      login: string;
      signup: string;
      account: string;
    };
    /**
     * La porte du test de niveau (étude 39) : le titre, la promesse, les trois faits, le bouton.
     * App-wide parce que l'ACCUEIL les montre — le catalogue `i18n-placement` reste paresseux,
     * chargé avec les écrans du test seulement. L'entrée du test relit ces mêmes clés.
     */
    placementDoor: {
      kicker: string;
      title: string;
      /** `{n}` questions. */
      factQuestions: string;
      factMinutes: string;
      factBilan: string;
      start: string;
    };
    footer: { tagline: string; rights: string; legalLink: string };
    /**
     * Attributs de héros des matières (« Force », « Sagesse »…) : la valeur vient du
     * contenu, en français ; `attributeLabel` la traduit quand elle est connue ici.
     */
    attributes: {
      label: string;
      force: string;
      esprit: string;
      sagesse: string;
      agilite: string;
      observation: string;
      logique: string;
      vitalite: string;
      polyvalence: string;
      exploration: string;
      richesse: string;
      strategie: string;
      memoire: string;
      /** Un attribut que le contenu écrit déjà en arabe (éducation islamique). */
      قيم: string;
    };
    /** Titres d'onglet des pages publiques (`pageTitle`, `src/lib/i18n/head.ts`) — le français est celui que lisent les robots. */
    titles: {
      programme: string;
      extras: string;
      suivi: string;
      auth: string;
      subject: string;
      level: string;
      practice: string;
      mission: string;
    };
    landing: {
      freeBadge: string;
      heroTitle: string;
      heroSubtitle: string;
      ctaProgramme: string;
      ctaExtras: string;
      personaStudentTitle: string;
      personaStudentDesc: string;
      personaParentTitle: string;
      personaParentDesc: string;
      personaTeacherTitle: string;
      personaTeacherDesc: string;
      personaStudentCta: string;
      personaParentCta: string;
      personaTeacherCta: string;
      proofBandKicker: string;
      proofStatSubjects: string;
      proofStatLessons: string;
      proofStatExercises: string;
      proofSampleCta: string;
      cyclesTitle: string;
      cyclesSubtitle: string;
      proofCoursesTitle: string;
      proofCoursesDesc: string;
      proofExercisesTitle: string;
      proofExercisesDesc: string;
      proofConformTitle: string;
      proofConformDesc: string;
      gameKicker: string;
      gameTitle: string;
      gameDesc: string;
      gameFeatXp: string;
      gameFeatBadges: string;
      gameFeatRanking: string;
      gameCta: string;
      gameCtaAuthed: string;
      languesKicker: string;
      languesTitle: string;
      languesSubtitle: string;
      languesCta: string;
      languesFrName: string;
      languesFrStandard: string;
      languesEnName: string;
      languesEnStandard: string;
      familleKicker: string;
      familleTitle: string;
      familleSubtitle: string;
      familleFeatTrack: string;
      familleFeatInsights: string;
      familleFeatAdvice: string;
      familleFeatPrint: string;
      familleStepsTitle: string;
      familleStep1: string;
      familleStep2: string;
      familleStep3: string;
      familleCta: string;
      familleCtaAuthed: string;
    };
    cycles: {
      primaire: string;
      college: string;
      lycee: string;
      primaireYears: string;
      collegeYears: string;
      lyceeYears: string;
      concours6: string;
      concours9: string;
      bac: string;
    };
    catalogue: {
      programmeKicker: string;
      programmeTitle: string;
      programmeDesc: string;
      programmeEmpty: string;
      extrasLinkQuestion: string;
      extrasLinkCta: string;
      extrasKicker: string;
      extrasTitle: string;
      extrasDesc: string;
      extrasEmpty: string;
      cardComingSoon: string;
      cardContent: string;
      cardConcoursBadge: string;
      cardSubjects: string;
      themeDescAnglais: string;
      themeDescFrancais: string;
      themeDescCultureGenerale: string;
      themeDescMuscleCerveau: string;
      themeDescEducationIslamique: string;
      /** Sober description of a lycée year page (public register). */
      lyceeYearDesc: string;
    };
    niveau: {
      backProgramme: string;
      backExtras: string;
      chooseSubject: string;
      comingSoonTitle: string;
      comingSoonDesc: string;
      choose: string;
      choosing: string;
      /** R-6 étude 16 — honest note under the « choose » switch button. */
      switchNote: string;
      /** Titre du bloc listant le reste du programme officiel de la classe. */
      soonHeading: string;
      /** Note sous ce titre : ces matières sont au programme, pas encore ouvertes. */
      soonNote: string;
    };
    reader: {
      defaultSubject: string;
      courseTab: string;
      summaryTab: string;
      toc: string;
      figureCount: string;
      figureCountOne: string;
      zoomFigure: string;
      print: string;
      courseSoon: string;
      practiceCta: string;
      quizFirstCta: string;
      inviteTitle: string;
      inviteDesc: string;
      inviteCta: string;
      manuelTitle: string;
      manuelHint: string;
      manuelPage: string;
      manuelOpen: string;
      manuelPrev: string;
      manuelNext: string;
      /** Étude 23 — « En vidéo » section of the course reader. */
      videoSectionTitle: string;
      /** aria-label of the play facade — {title} + {m} minutes. */
      videoPlay: string;
      /** Hosting attribution on the facade — {host}. */
      videoHostedBy: string;
      /** Duration badge — {m} minutes (Western digits). */
      videoDuration: string;
      /** Child-readable two-click consent micro-label (étude 23 R-4). */
      videoLoadHint: string;
      /** Étude 23 — heading of the review-video block on a failed result screen. */
      videoReviewTitle: string;
    };
    subject: {
      chapter: string;
      readCourse: string;
      resumeHere: string;
      missionsProgress: string;
      quizToPass: string;
      unlocksChapter: string;
      quizContract: string;
      /** Bandeau du compte de test (admin) : toutes les missions ouvertes, sans quiz ni ordre. */
      unrestrictedBanner: string;
      /** En-tête du groupe fourre-tout quand une matière n'a rattaché qu'une partie de ses chapitres à un domaine. */
      otherChapters: string;
      /** Avancement d'un domaine, en chapitres terminés — `{done}`, `{total}`. */
      chaptersProgress: string;
      manuelTitle: string;
      manuelHint: string;
      manuelOpen: string;
      manuelTome: string;
    };
    practice: {
      back: string;
      reviewCourse: string;
      modeKicker: string;
      subtitle: string;
      scoreCorrect: string;
      questionN: string;
      correctAria: string;
      yourAnswerAria: string;
      checkError: string;
      checkCta: string;
      answerAllHint: string;
      restart: string;
      questCta: string;
      continueCta: string;
      inviteDesc: string;
      /** Invitation quand la mission a une récompense connue — `{xp}`. Gain futur, jamais une perte (é31 R-20, é38 R-8). */
      inviteValue: string;
      inviteCta: string;
    };
    print: { copyrightNotice: string };
    legal: {
      title: string;
      intro: string;
      ipTitle: string;
      ipBody: string;
      useTitle: string;
      useBody: string;
      brandTitle: string;
      brandBody: string;
      contactTitle: string;
      contactBody: string;
      lawTitle: string;
      lawBody: string;
      updated: string;
    };
    /** Étude 38 lot 5 — la carte « Reprendre » du visiteur sans compte (accueil, programme). */
    resume: {
      kicker: string;
      forget: string;
      forgetLabel: string;
    };
  };
  // Motivational quotes
  quotes: Array<{ text: string; author: string }>;
};
