interface IconProps {
  className?: string;
}

const base = (className = 'h-4 w-4') => ({
  className,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const IconLink = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' />
    <path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' />
  </svg>
);

export const IconCopy = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='9' y='9' width='13' height='13' rx='2' ry='2' />
    <path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' />
  </svg>
);

export const IconCheck = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polyline points='20 6 9 17 4 12' />
  </svg>
);

export const IconQr = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='3' width='7' height='7' rx='1' />
    <rect x='14' y='3' width='7' height='7' rx='1' />
    <rect x='3' y='14' width='7' height='7' rx='1' />
    <path d='M14 14h3v3h-3z' />
    <path d='M17 17h4v4h-4z' />
    <path d='M21 14v.01' />
    <path d='M14 21v.01' />
  </svg>
);

export const IconSparkles = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z' />
  </svg>
);

export const IconDice = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='3' width='18' height='18' rx='3' />
    <circle cx='8.5' cy='8.5' r='1' fill='currentColor' />
    <circle cx='15.5' cy='8.5' r='1' fill='currentColor' />
    <circle cx='12' cy='12' r='1' fill='currentColor' />
    <circle cx='8.5' cy='15.5' r='1' fill='currentColor' />
    <circle cx='15.5' cy='15.5' r='1' fill='currentColor' />
  </svg>
);

export const IconRefresh = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M21 12a9 9 0 1 1-2.64-6.36L21 8' />
    <polyline points='21 3 21 8 16 8' />
  </svg>
);

export const IconTrash = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polyline points='3 6 5 6 21 6' />
    <path d='M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' />
    <path d='M10 11v6M14 11v6' />
    <path d='M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' />
  </svg>
);

export const IconEdit = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7' />
    <path d='M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z' />
  </svg>
);

export const IconExternal = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' />
    <polyline points='15 3 21 3 21 9' />
    <line x1='10' y1='14' x2='21' y2='3' />
  </svg>
);

export const IconSearch = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx='11' cy='11' r='8' />
    <line x1='21' y1='21' x2='16.65' y2='16.65' />
  </svg>
);

export const IconChevronDown = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polyline points='6 9 12 15 18 9' />
  </svg>
);

export const IconChevronRight = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polyline points='9 18 15 12 9 6' />
  </svg>
);

export const IconSun = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx='12' cy='12' r='4' />
    <path d='M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41' />
  </svg>
);

export const IconMoon = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' />
  </svg>
);

export const IconSettings = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx='12' cy='12' r='3' />
    <path d='M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z' />
  </svg>
);

export const IconSidePanel = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='3' width='18' height='18' rx='2' />
    <line x1='15' y1='3' x2='15' y2='21' />
  </svg>
);

export const IconChart = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <line x1='18' y1='20' x2='18' y2='10' />
    <line x1='12' y1='20' x2='12' y2='4' />
    <line x1='6' y1='20' x2='6' y2='14' />
  </svg>
);

export const IconPlus = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <line x1='12' y1='5' x2='12' y2='19' />
    <line x1='5' y1='12' x2='19' y2='12' />
  </svg>
);

export const IconX = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <line x1='18' y1='6' x2='6' y2='18' />
    <line x1='6' y1='6' x2='18' y2='18' />
  </svg>
);

export const IconDownload = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' />
    <polyline points='7 10 12 15 17 10' />
    <line x1='12' y1='15' x2='12' y2='3' />
  </svg>
);

export const IconUpload = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' />
    <polyline points='17 8 12 3 7 8' />
    <line x1='12' y1='3' x2='12' y2='15' />
  </svg>
);

export const IconShield = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' />
  </svg>
);

export const IconGlobe = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx='12' cy='12' r='10' />
    <line x1='2' y1='12' x2='22' y2='12' />
    <path d='M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' />
  </svg>
);

export const IconLock = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='11' width='18' height='11' rx='2' ry='2' />
    <path d='M7 11V7a5 5 0 0 1 10 0v4' />
  </svg>
);

export const IconClock = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <circle cx='12' cy='12' r='10' />
    <polyline points='12 6 12 12 16 14' />
  </svg>
);

export const IconLayers = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polygon points='12 2 2 7 12 12 22 7 12 2' />
    <polyline points='2 17 12 22 22 17' />
    <polyline points='2 12 12 17 22 12' />
  </svg>
);

export const IconServer = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='2' y='2' width='20' height='8' rx='2' ry='2' />
    <rect x='2' y='14' width='20' height='8' rx='2' ry='2' />
    <line x1='6' y1='6' x2='6.01' y2='6' />
    <line x1='6' y1='18' x2='6.01' y2='18' />
  </svg>
);

export const IconBroom = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M12 2l3 3-8 8-3-3 8-8z' />
    <path d='M4 13l7 7-3 2-6-6 2-3z' />
    <path d='M15 5l4 4' />
  </svg>
);

export const IconSpinner = ({ className = 'h-4 w-4 animate-spin' }: IconProps) => (
  <svg className={className} viewBox='0 0 24 24' fill='none'>
    <circle
      className='opacity-25'
      cx='12'
      cy='12'
      r='10'
      stroke='currentColor'
      strokeWidth='3'
    />
    <path
      className='opacity-90'
      fill='currentColor'
      d='M4 12a8 8 0 018-8v3a5 5 0 00-5 5H4z'
    />
  </svg>
);

export const IconSliders = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <line x1='4' y1='21' x2='4' y2='14' />
    <line x1='4' y1='10' x2='4' y2='3' />
    <line x1='12' y1='21' x2='12' y2='12' />
    <line x1='12' y1='8' x2='12' y2='3' />
    <line x1='20' y1='21' x2='20' y2='16' />
    <line x1='20' y1='12' x2='20' y2='3' />
    <line x1='1' y1='14' x2='7' y2='14' />
    <line x1='9' y1='8' x2='15' y2='8' />
    <line x1='17' y1='16' x2='23' y2='16' />
  </svg>
);

export const IconTag = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z' />
    <line x1='7' y1='7' x2='7.01' y2='7' />
  </svg>
);

export const IconAlert = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z' />
    <line x1='12' y1='9' x2='12' y2='13' />
    <line x1='12' y1='17' x2='12.01' y2='17' />
  </svg>
);

export const IconMarkdown = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='2' y='5' width='20' height='14' rx='2' />
    <path d='M6 15V9l3 3 3-3v6' />
    <path d='M17 9v6m0 0l-2-2m2 2l2-2' />
  </svg>
);

export const IconLanguage = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M5 8l6 6' />
    <path d='M4 14l6-6 2-3' />
    <path d='M2 5h12' />
    <path d='M7 2h1' />
    <path d='M22 22l-5-10-5 10' />
    <path d='M14 18h6' />
  </svg>
);

export const IconEye = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z' />
    <circle cx='12' cy='12' r='3' />
  </svg>
);

export const IconEyeOff = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M9.88 9.88a3 3 0 1 0 4.24 4.24' />
    <path d='M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68' />
    <path d='M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61' />
    <line x1='2' y1='2' x2='22' y2='22' />
  </svg>
);

export const IconClipboard = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='8' y='2' width='8' height='4' rx='1' ry='1' />
    <path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2' />
  </svg>
);

export const IconArrowLeft = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <line x1='19' y1='12' x2='5' y2='12' />
    <polyline points='12 19 5 12 12 5' />
  </svg>
);

export const IconChevronsUpDown = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polyline points='7 15 12 20 17 15' />
    <polyline points='7 9 12 4 17 9' />
  </svg>
);

export const IconPin = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M12 17v5' />
    <path d='M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' />
  </svg>
);

export const IconCoffee = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M17 8h1a4 4 0 1 1 0 8h-1' />
    <path d='M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z' />
    <line x1='6' y1='2' x2='6' y2='4' />
    <line x1='10' y1='2' x2='10' y2='4' />
    <line x1='14' y1='2' x2='14' y2='4' />
  </svg>
);

export const IconHeart = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <path d='M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z' />
  </svg>
);

export const IconHeartSpark = ({ className = 'h-4 w-4' }: IconProps) => (
  <svg className={className} viewBox='0 0 24 24' fill='none'>
    <path
      d='M11.35 20.15a1.1 1.1 0 0 0 1.3 0C16.2 17.55 20 14.3 20 10.2c0-2.75-2.1-4.8-4.65-4.8-1.55 0-2.85.75-3.35 1.85-.5-1.1-1.8-1.85-3.35-1.85C6.1 5.4 4 7.45 4 10.2c0 4.1 3.8 7.35 7.35 9.95Z'
      fill='#f43f5e'
    />
    <path
      d='M19.2 2.2l.65 1.95 1.95.65-1.95.65-.65 1.95-.65-1.95-1.95-.65 1.95-.65.65-1.95Z'
      fill='#f59e0b'
    />
  </svg>
);

export const IconStar = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <polygon points='12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' />
  </svg>
);

export const IconTable = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='3' width='18' height='18' rx='2' />
    <line x1='3' y1='9' x2='21' y2='9' />
    <line x1='3' y1='15' x2='21' y2='15' />
    <line x1='9' y1='9' x2='9' y2='21' />
  </svg>
);

export const IconGrid = ({ className }: IconProps) => (
  <svg {...base(className)}>
    <rect x='3' y='3' width='7' height='7' rx='1.5' />
    <rect x='14' y='3' width='7' height='7' rx='1.5' />
    <rect x='3' y='14' width='7' height='7' rx='1.5' />
    <rect x='14' y='14' width='7' height='7' rx='1.5' />
  </svg>
);

export const IconBrandMark = ({ className = 'h-6 w-6' }: IconProps) => (
  <svg className={className} viewBox='0 0 32 32' fill='none'>
    <rect x='0.5' y='0.5' width='31' height='31' rx='7.5' fill='#18181b' />
    <rect
      x='1'
      y='1'
      width='30'
      height='30'
      rx='7'
      stroke='#ffffff'
      strokeOpacity='0.14'
      strokeWidth='1'
    />
    <path d='M15.3 16.5L22.9 14.9L13.2 26.8L15.1 17.1Z' fill='#10b981' />
    <path d='M18.8 5.2L16.7 15.5L9.1 17.1Z' fill='#ffffff' />
    <path d='M9.1 17.1L16.7 14.9L22.9 14.9L15.3 17.1Z' fill='#ffffff' fillOpacity='0.94' />
  </svg>
);
