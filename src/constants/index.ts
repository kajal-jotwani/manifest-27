import { TemplateType, TemplateSlot, CanvasBg } from '../types';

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
    'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=800&q=80',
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
    'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=800&q=80',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&q=80',
    'https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&q=80',
    'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800&q=80'
  ],
  wellness: [
    'https://images.unsplash.com/photo-1506126613408-eca07ce68773?w=800&q=80',
    'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=800&q=80',
    'https://images.unsplash.com/photo-1508672019048-805c876b67e2?w=800&q=80',
    'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800&q=80',
    'https://images.unsplash.com/photo-1512438248247-f0f2a5a8b7f0?w=800&q=80'
  ],
  aesthetic: [
    'https://images.unsplash.com/photo-1518531933037-91b2f5f229cc?w=800&q=80',
    'https://images.unsplash.com/photo-1528459801416-a9e53bbf4e17?w=800&q=80',
    'https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=800&q=80',
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=800&q=80',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&q=80'
  ]
};

export const STICKY_COLORS = ['#c1f7d5', '#e3d5ff', '#ffcfcf', '#c9e7ff', '#b794f4'];

export const CANVAS_BACKGROUNDS: CanvasBg[] = [
  { id: 'dots', name: 'Dot Grid', className: 'bg-white', style: { backgroundImage: 'radial-gradient(#d1d1d1 1px, transparent 1px)', backgroundSize: '24px 24px' } },
  { id: 'neon-purple-1', name: 'Ultra Violet', className: 'bg-[#0f051d]', style: { backgroundImage: 'linear-gradient(135deg, #2d0a4e 0%, #0f051d 100%)' } },
  { id: 'neon-purple-2', name: 'Neon Dream', className: 'bg-[#1a0b2e]', style: { backgroundImage: 'radial-gradient(circle at 20% 20%, #4a1d8e 0%, #1a0b2e 100%)' } },
  { id: 'cyber-mesh', name: 'Cyber Mesh', className: 'bg-[#0a0a0c]', style: { backgroundImage: 'linear-gradient(to right, #1d1d2b 1px, transparent 1px), linear-gradient(to bottom, #1d1d2b 1px, transparent 1px)', backgroundSize: '30px 30px' } },
  { id: 'paper', name: 'Draft Paper', className: 'bg-[#fdfcf0]', style: { backgroundImage: 'linear-gradient(#e5e5e5 1px, transparent 1px), linear-gradient(90deg, #e5e5e5 1px, transparent 1px)', backgroundSize: '20px 20px' } },
  { id: 'mint', name: 'Soft Mint', className: 'bg-[#f0fff4]' },
];

