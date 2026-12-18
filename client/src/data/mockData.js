export const NAV_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    description: 'Overview of your learning workspace',
  },
  {
    id: 'study-material',
    label: 'Study Material',
    description: 'Upload and manage PDF study documents',
  },
  {
    id: 'ai-tutor',
    label: 'AI Learning Tutor',
    description: 'Multilingual bilingual tutoring interface',
  },
  {
    id: 'practice-quiz',
    label: 'Practice Quiz',
    description: 'Interactive quiz layout (demo content)',
  },
  {
    id: 'learning-progress',
    label: 'Learning Progress',
    description: 'Topic tracking and progress cards (sample data)',
  },
];

export const OVERVIEW_ACTIVITIES = [
  {
    id: 'sessions',
    label: 'Study Sessions',
    value: '12',
    meta: 'Demo sample · This week',
    icon: 'book',
  },
  {
    id: 'materials',
    label: 'Sample Documents',
    value: '3',
    meta: 'Demo sample · Ready to preview',
    icon: 'file',
  },
  {
    id: 'languages',
    label: 'Active Languages',
    value: 'EN / తె',
    meta: 'English & Telugu supported',
    icon: 'languages',
  },
  {
    id: 'readiness',
    label: 'Topic Mastery',
    value: '68%',
    meta: 'Demo sample · Across 4 topics',
    icon: 'trending',
  },
];

export const RECENT_MATERIALS = [
  {
    id: 'mat-1',
    title: 'Introduction to Cell Biology — Chapter 2.pdf',
    subject: 'Biology',
    language: 'English + Telugu Notes',
    lastStudied: 'Sample entry · 2 hours ago',
  },
  {
    id: 'mat-2',
    title: 'Linear Equations & Matrices Summary.pdf',
    subject: 'Mathematics',
    language: 'English',
    lastStudied: 'Sample entry · Yesterday',
  },
  {
    id: 'mat-3',
    title: 'Indian Constitution & Fundamental Rights.pdf',
    subject: 'Civics',
    language: 'Telugu + English',
    lastStudied: 'Sample entry · 3 days ago',
  },
];

export const TUTOR_PRESETS = [
  {
    id: 'preset-en-beginner',
    title: 'Beginner · English',
    description: 'Simple step-by-step explanations with everyday examples.',
    language: 'English',
    difficulty: 'Beginner',
  },
  {
    id: 'preset-te-beginner',
    title: 'Beginner · తెలుగు (Telugu)',
    description: 'Foundational concepts explained clearly in Telugu.',
    language: 'Telugu',
    difficulty: 'Beginner',
  },
  {
    id: 'preset-en-intermediate',
    title: 'Intermediate · English',
    description: 'Structured reasoning with exam-oriented terminology.',
    language: 'English',
    difficulty: 'Intermediate',
  },
];

export const TUTOR_STARTER_PROMPTS = {
  English: [
    'Summarize the key concepts from my uploaded PDF in simple terms.',
    'Explain Newton’s Second Law with a real-life example.',
    'Create 3 key revision points for an exam.',
  ],
  Telugu: [
    'నా PDF లోని ముఖ్యమైన అంశాలను సులభంగా వివరించండి.',
    'కిరణజన్య సంయోగక్రియ (Photosynthesis) గురించి సులభంగా చెప్పండి.',
    'పరీక్ష కోసం 3 ముఖ్యమైన పాయింట్లు ఇవ్వండి.',
  ],
};

export const SAMPLE_PROGRESS_CARDS = [
  {
    id: 'prog-1',
    label: 'Topics Tracked (Sample)',
    value: '4 Topics',
    detail: 'Demonstration progress summary',
  },
  {
    id: 'prog-2',
    label: 'Average Completion (Sample)',
    value: '68%',
    detail: 'Calculated from placeholder topic data',
  },
  {
    id: 'prog-3',
    label: 'Preferred Difficulty (Sample)',
    value: 'Intermediate',
    detail: 'Adaptive level placeholder',
  },
  {
    id: 'prog-4',
    label: 'Bilingual Coverage (Sample)',
    value: 'EN + తెలుగు',
    detail: 'Dual-language concept support',
  },
];

export const SAMPLE_TOPIC_TRACKING = [
  {
    id: 'topic-1',
    name: 'Cell Structure & Function',
    subject: 'Biology',
    language: 'English & Telugu',
    progress: 82,
    status: 'On Track (Demo)',
    lastReviewed: 'Sample · Today',
  },
  {
    id: 'topic-2',
    name: 'Linear Algebra Basics',
    subject: 'Mathematics',
    language: 'English',
    progress: 65,
    status: 'In Progress (Demo)',
    lastReviewed: 'Sample · Yesterday',
  },
  {
    id: 'topic-3',
    name: 'Thermodynamics — Laws & Applications',
    subject: 'Physics',
    language: 'Telugu & English',
    progress: 50,
    status: 'In Progress (Demo)',
    lastReviewed: 'Sample · 3 days ago',
  },
  {
    id: 'topic-4',
    name: 'Constitutional Framework',
    subject: 'Civics',
    language: 'Telugu',
    progress: 75,
    status: 'On Track (Demo)',
    lastReviewed: 'Sample · 4 days ago',
  },
];
