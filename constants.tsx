
import { TemplateType, TemplateSlot } from './types';

export const TEMPLATE_SLOTS: Record<TemplateType, TemplateSlot[]> = {
  [TemplateType.DREAMER]: [
    { id: 0, className: 'col-span-2 row-span-2' },
    { id: 1, className: 'col-span-1 row-span-1' },
    { id: 2, className: 'col-span-1 row-span-1' },
    { id: 3, className: 'col-span-1 row-span-2' },
    { id: 4, className: 'col-span-1 row-span-1' },
  ],
  [TemplateType.HUSTLER]: [
    { id: 0, className: 'col-span-3 row-span-1' },
    { id: 1, className: 'col-span-1 row-span-2' },
    { id: 2, className: 'col-span-2 row-span-1' },
    { id: 3, className: 'col-span-1 row-span-1' },
    { id: 4, className: 'col-span-1 row-span-1' },
  ],
  [TemplateType.ZEN]: [
    { id: 0, className: 'col-span-2 row-span-3' },
    { id: 1, className: 'col-span-2 row-span-1' },
    { id: 2, className: 'col-span-1 row-span-2' },
    { id: 3, className: 'col-span-1 row-span-2' },
  ],
  [TemplateType.SCRAPBOOK]: [
    { id: 0, className: 'col-span-2 row-span-2 rotate-1 scale-105' },
    { id: 1, className: 'col-span-2 row-span-1 -rotate-2' },
    { id: 2, className: 'col-span-1 row-span-2 rotate-3 z-10' },
    { id: 3, className: 'col-span-1 row-span-2 -rotate-1' },
    { id: 4, className: 'col-span-2 row-span-1 rotate-1' },
  ],
  [TemplateType.AURA]: [
    { id: 0, className: 'col-span-4 row-span-2 rounded-full overflow-hidden' },
    { id: 1, className: 'col-span-2 row-span-2 rounded-2xl' },
    { id: 2, className: 'col-span-2 row-span-2 rounded-2xl' },
  ]
};

export const IMAGE_CATEGORIES = {
  fitness: [
    'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=80',
    'https://images.unsplash.com/photo-1583454110551-21f2fa298573?w=800&q=80',
    'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=800&q=80',
    'https://images.unsplash.com/photo-1574680096145-d05b474e2155?w=800&q=80',
    'https://images.unsplash.com/photo-1594882645126-14020914d58d?w=800&q=80'
  ],
  career: [
    'https://images.unsplash.com/photo-1497215728101-856f4ea42174?w=800&q=80',
    'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=800&q=80',
    'https://images.unsplash.com/photo-1542744094-24638eff58bb?w=800&q=80',
    'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?w=800&q=80',
    'https://images.unsplash.com/photo-1499750310107-5fef28a66643?w=800&q=80'
  ],
  travel: [
    'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?w=800&q=80',
    'https://images.unsplash.com/photo-1506929197391-4bd26e7993f9?w=800&q=80',
    'https://images.unsplash.com/photo-1493246507139-91e8bef99c02?w=800&q=80',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&q=80',
    'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800&q=80'
  ],
  wellness: [
    'https://images.unsplash.com/photo-1545208393-216c7fb1ba9d?w=800&q=80',
    'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800&q=80',
    'https://images.unsplash.com/photo-1591343395582-993f02de1e72?w=800&q=80',
    'https://images.unsplash.com/photo-1508672019048-805c876b67e2?w=800&q=80',
    'https://images.unsplash.com/photo-1512438248247-f0f2a5a8b7f0?w=800&q=80'
  ],
  aesthetic: [
    'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=800&q=80',
    'https://images.unsplash.com/photo-1528459801416-a9e53bbf4e17?w=800&q=80',
    'https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=800&q=80',
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=800&q=80',
    'https://images.unsplash.com/photo-1502759683299-cdcd69742c81?w=800&q=80'
  ]
};
