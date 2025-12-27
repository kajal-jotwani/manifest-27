
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Download, Plus, Trash2, Image as ImageIcon, 
  Sparkles, Wand2, X, Send, RefreshCcw, 
  Type as TypeIcon, Maximize2, MousePointer2, 
  Palette, Upload, Move
} from 'lucide-react';
import { Category, VisionItem, Quote, CanvasBg } from './types';
import { IMAGE_CATEGORIES } from './constants';
import { gemini } from './geminiService';
import { toPng } from 'html-to-image';

const STICKY_COLORS = ['#c1f7d5', '#e3d5ff', '#ffcfcf', '#c9e7ff', '#b794f4'];

const CANVAS_BACKGROUNDS: CanvasBg[] = [
  { id: 'dots', name: 'Dot Grid', className: 'bg-white', style: { backgroundImage: 'radial-gradient(#d1d1d1 1px, transparent 1px)', backgroundSize: '24px 24px' } },
  { id: 'neon-purple-1', name: 'Ultra Violet', className: 'bg-[#0f051d]', style: { backgroundImage: 'linear-gradient(135deg, #2d0a4e 0%, #0f051d 100%)' } },
  { id: 'neon-purple-2', name: 'Neon Dream', className: 'bg-[#1a0b2e]', style: { backgroundImage: 'radial-gradient(circle at 20% 20%, #4a1d8e 0%, #1a0b2e 100%)' } },
  { id: 'cyber-mesh', name: 'Cyber Mesh', className: 'bg-[#0a0a0c]', style: { backgroundImage: 'linear-gradient(to right, #1d1d2b 1px, transparent 1px), linear-gradient(to bottom, #1d1d2b 1px, transparent 1px)', backgroundSize: '30px 30px' } },
  { id: 'paper', name: 'Draft Paper', className: 'bg-[#fdfcf0]', style: { backgroundImage: 'linear-gradient(#e5e5e5 1px, transparent 1px), linear-gradient(90deg, #e5e5e5 1px, transparent 1px)', backgroundSize: '20px 20px' } },
  { id: 'mint', name: 'Soft Mint', className: 'bg-[#f0fff4]' },
];

const ManifestTitle: React.FC<{ text: string; onChange: (val: string) => void }> = ({ text, onChange }) => {
  const [isHovered, setIsHovered] = useState(false);
  const color = "#96f78a";
  const duration = "0.4s";
  const ease = "ease-out";

  return (
    <div 
      className="relative inline-block"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <input
        value={text}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="bg-transparent border-none text-4xl md:text-6xl font-heading font-black tracking-tighter focus:ring-0 uppercase italic text-black cursor-text relative z-10 p-0"
      />
      <svg className="absolute -bottom-2 left-0 w-full h-8 pointer-events-none overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 20">
        <path
          d="M2,15 Q18,19 34,15 T66,15 T98,15"
          fill="none"
          stroke={color}
          strokeWidth="4"
          strokeLinecap="round"
          style={{
            strokeOpacity: 0.8,
            strokeDasharray: 100,
            strokeDashoffset: isHovered ? 0 : 100,
            transition: `stroke-dashoffset ${duration} ${ease}`,
            filter: 'url(#scribble-wobble)',
          }}
        />
      </svg>
    </div>
  );
};

const ScribbleHint: React.FC<{ children: React.ReactNode; color?: string; className?: string }> = ({ children, color = "black", className = "" }) => {
  const [isHovered, setIsHovered] = useState(false);
  
  return (
    <div 
      className={`relative inline-block cursor-default ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{ paddingBottom: '0.15em', color: 'black' }}
    >
      <span className="relative z-10">{children}</span>
      <svg className="absolute bottom-0 left-0 w-full h-[8px] pointer-events-none" preserveAspectRatio="none" viewBox="0 0 100 20">
        <path
          d="M2,15 Q18,19 34,15 T66,15 T98,15"
          fill="none"
          stroke={color}
          strokeWidth="3"
          style={{
            strokeOpacity: 0.25,
            strokeDasharray: 100,
            strokeDashoffset: isHovered ? 0 : 100,
            transition: 'stroke-dashoffset 0.4s ease-out',
            filter: 'url(#scribble-wobble)',
          }}
        />
      </svg>
    </div>
  );
};

const App: React.FC = () => {
  const [items, setItems] = useState<VisionItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<Category>(Category.AESTHETIC);
  const [activeBg, setActiveBg] = useState<CanvasBg>(CANVAS_BACKGROUNDS[0]);
  const [boardTitle, setBoardTitle] = useState("MANIFEST '26");
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [highestZ, setHighestZ] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => { handleGenerateQuotes(); }, [activeCategory]);

  const handleGenerateQuotes = async () => {
    const newQuotes = await gemini.generateQuotes(activeCategory);
    setQuotes(newQuotes);
  };

  const addItem = (type: 'image' | 'text', urlOrContent: string, customX?: number, customY?: number) => {
    const newItem: VisionItem = {
      id: Math.random().toString(36).substr(2, 9),
      type,
      url: type === 'image' ? urlOrContent : undefined,
      content: type === 'text' ? urlOrContent : undefined,
      x: customX ?? (Math.random() * 50 + 10), 
      y: customY ?? (Math.random() * 50 + 10),
      rotation: (Math.random() - 0.5) * 15,
      scale: 1,
      zIndex: highestZ + 1,
      backgroundColor: type === 'text' ? STICKY_COLORS[Math.floor(Math.random() * STICKY_COLORS.length)] : undefined,
    };
    setItems(prev => [...prev, newItem]);
    setHighestZ(prev => prev + 1);
    setSelectedId(newItem.id);
  };

  const handleScaleChange = (id: string, newScale: number) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, scale: Math.max(0.5, Math.min(newScale, 4)) } : item));
  };

  const updateItemPos = (id: string, x: number, y: number) => {
    setItems(prev => prev.map(item => item.id === id ? { ...item, x, y } : item));
  };

  const handleMagicManifest = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    setItems([]); 
    
    try {
      const mainImg = await gemini.generateImage(`${aiPrompt} - centerpiece`);
      if (mainImg) addItem('image', mainImg, 35, 20);

      const generatedQuotes = await gemini.generateQuotes(aiPrompt);
      generatedQuotes.forEach((q, i) => {
        addItem('text', q.text, 10 + (i * 30), 70);
      });

      const detailImg = await gemini.generateImage(`${aiPrompt} - aesthetic detail`);
      if (detailImg) addItem('image', detailImg, 65, 10);
      
      const vibeImg = await gemini.generateImage(`${aiPrompt} - textures`);
      if (vibeImg) addItem('image', vibeImg, 10, 35);
    } catch (e) {
      console.error(e);
    } finally {
      setAiPrompt('');
      setIsGenerating(false);
    }
  };

  const handleFile = (file: File, x?: number, y?: number) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => addItem('image', reader.result as string, x, y);
      reader.readAsDataURL(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file, x, y);
    }
  };

  const downloadBoard = async () => {
    if (boardRef.current && !isDownloading) {
      setIsDownloading(true);
      setSelectedId(null);
      try {
        const dataUrl = await toPng(boardRef.current, { cacheBust: true, pixelRatio: 2 });
        const link = document.createElement('a');
        link.download = `manifest-2026.png`;
        link.href = dataUrl;
        link.click();
      } catch (err) { console.error('Download failed', err); }
      setIsDownloading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col md:flex-row relative bg-[#f4f4f4] text-black">
      {/* Sidebar */}
      <aside className="w-full md:w-[380px] bg-white border-r-[1px] border-black h-screen flex flex-col z-[100] p-6 shadow-[4px_0px_0px_0px_rgba(0,0,0,0.05)]">
        <header className="mb-6 flex-shrink-0">
          <div className="flex items-center gap-3">
             <div className="w-8 h-8 bg-[#96f78a] border-[1px] border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] flex items-center justify-center -rotate-6">
              <Sparkles size={16} />
            </div>
            <h1 className="font-heading font-black text-xl uppercase tracking-tighter italic">Manifest '26</h1>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto space-y-6 no-scrollbar pb-6">
          {/* AI Magic */}
          <div className="brutal-card p-4 bg-[#f3edff]">
            <h2 className="text-[10px] font-black uppercase tracking-widest mb-3 flex items-center gap-2">
              <Sparkles size={12} /> Magic AI Board
            </h2>
            <div className="relative">
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="DESCRIBE YOUR 2026 VIBE..."
                className="w-full h-24 p-3 bg-white border-[1px] border-black text-xs font-bold focus:outline-none placeholder:text-gray-300 resize-none text-black"
              />
              <button
                onClick={handleMagicManifest}
                disabled={isGenerating || !aiPrompt.trim()}
                className="brutal-btn absolute bottom-2 right-2 p-2 disabled:opacity-50"
              >
                {isGenerating ? <RefreshCcw size={14} className="animate-spin" /> : <Wand2 size={14} />}
              </button>
            </div>
          </div>

          {/* Backgrounds */}
          <div className="brutal-card p-4">
            <h2 className="text-[10px] font-black uppercase tracking-widest mb-3 flex items-center gap-2">
              <Palette size={12} /> Aesthetic BG
            </h2>
            <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
              {CANVAS_BACKGROUNDS.map(bg => (
                <button
                  key={bg.id}
                  onClick={() => setActiveBg(bg)}
                  className={`flex-shrink-0 w-10 h-10 border-[1px] border-black transition-all ${bg.className} ${activeBg.id === bg.id ? 'ring-2 ring-black ring-offset-2' : ''}`}
                  style={bg.style}
                />
              ))}
            </div>
          </div>

          {/* Manual Add */}
          <div className="brutal-card p-4">
            <h2 className="text-[10px] font-black uppercase tracking-widest mb-3 flex items-center gap-2">
              <TypeIcon size={12} /> Add Text
            </h2>
            <div className="flex gap-2">
              <input 
                placeholder="Write mantra..."
                className="flex-1 px-3 py-2 bg-gray-50 border-[1px] border-black text-xs font-bold focus:outline-none"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.currentTarget.value) {
                    addItem('text', e.currentTarget.value);
                    e.currentTarget.value = '';
                  }
                }}
              />
              <button 
                onClick={(e) => {
                  const input = e.currentTarget.previousElementSibling as HTMLInputElement;
                  if (input.value) { addItem('text', input.value); input.value = ''; }
                }}
                className="brutal-btn p-2"
              ><Plus size={16}/></button>
            </div>
          </div>

          {/* Library */}
          <div className="brutal-card p-4">
            <h2 className="text-[10px] font-black uppercase tracking-widest mb-3 flex items-center gap-2">
              <ImageIcon size={12} /> Asset Store
            </h2>
            <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1 no-scrollbar">
              {Object.values(Category).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`px-2 py-1 border-[1px] border-black text-[8px] font-black uppercase transition-all
                    ${activeCategory === cat ? 'bg-[#96f78a]' : 'bg-white hover:bg-gray-50'}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-4 gap-2">
              <label className="aspect-square bg-gray-50 border-[1px] border-dashed border-black flex flex-col items-center justify-center cursor-pointer hover:bg-gray-100">
                <Upload size={16} />
                <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFile(file);
                }} />
              </label>
              {IMAGE_CATEGORIES[activeCategory].map((url, idx) => (
                <button
                  key={idx}
                  onClick={() => addItem('image', url)}
                  className="aspect-square border-[1px] border-black overflow-hidden hover:scale-105 transition-transform"
                >
                  <img src={url} crossOrigin="anonymous" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <footer className="pt-4 flex-shrink-0">
          <button 
            onClick={downloadBoard}
            disabled={isDownloading}
            className="brutal-btn w-full py-3 flex items-center justify-center gap-2 text-[10px]"
          >
            {isDownloading ? <RefreshCcw className="animate-spin" size={14} /> : <Download size={14} />}
            {isDownloading ? 'SAVING...' : 'EXPORT MY VISION'}
          </button>
        </footer>
      </aside>

      {/* Canvas */}
      <main 
        className="flex-1 h-screen overflow-hidden flex flex-col items-center p-8 relative"
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
      >
        <header className="w-full max-w-5xl flex items-center justify-between mb-8 z-10 px-4">
          <ManifestTitle text={boardTitle} onChange={setBoardTitle} />
          <div className="flex gap-2">
             <button 
              onClick={() => { if(confirm('Clear all?')) setItems([]) }} 
              className="brutal-btn bg-white px-3 py-2 text-red-500 border-red-500 shadow-[2px_2px_0px_0px_#ef4444]"
             ><Trash2 size={20} /></button>
          </div>
        </header>

        <div 
          ref={boardRef}
          className={`w-full max-w-5xl flex-1 border-[1px] border-black relative shadow-[16px_16px_0px_0px_rgba(0,0,0,1)] transition-all ${activeBg.className}`}
          style={activeBg.style}
          onClick={() => setSelectedId(null)}
        >
          <AnimatePresence>
            {items.map((item) => {
              const isSelected = selectedId === item.id;

              return (
                <motion.div
                  key={item.id}
                  drag
                  dragMomentum={false}
                  dragElastic={0}
                  dragTransition={{ power: 0, timeConstant: 200 }}
                  dragConstraints={boardRef}
                  onDragStart={() => setSelectedId(item.id)}
                  onDrag={(e, info) => {
                    if (boardRef.current) {
                      const rect = boardRef.current.getBoundingClientRect();
                      const newX = ((info.point.x - rect.left) / rect.width) * 100;
                      const newY = ((info.point.y - rect.top) / rect.height) * 100;
                      // Update position during drag for smoother experience
                      updateItemPos(item.id, Math.max(0, Math.min(100, newX)), Math.max(0, Math.min(100, newY)));
                    }
                  }}
                  onDragEnd={(e, info) => {
                    if (boardRef.current) {
                      const rect = boardRef.current.getBoundingClientRect();
                      const newX = ((info.point.x - rect.left) / rect.width) * 100;
                      const newY = ((info.point.y - rect.top) / rect.height) * 100;
                      updateItemPos(item.id, Math.max(0, Math.min(100, newX)), Math.max(0, Math.min(100, newY)));
                    }
                  }}
                  whileDrag={{ scale: 1.05, zIndex: 1000 }}
                  initial={{ opacity: 0, scale: 0.5, left: `${item.x}%`, top: `${item.y}%`, rotate: item.rotation }}
                  animate={{ opacity: 1, scale: item.scale, rotate: item.rotation, left: `${item.x}%`, top: `${item.y}%` }}
                  exit={{ opacity: 0, scale: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  style={{ zIndex: isSelected ? 999 : item.zIndex, position: 'absolute' }}
                  className={`group cursor-move active:cursor-grabbing peel-animate`}
                >
                  <div 
                    onClick={(e) => { e.stopPropagation(); setSelectedId(item.id); }}
                    className={`relative p-2 border-[1px] border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] flex flex-col bg-white transition-all`}
                    style={item.type === 'text' ? { backgroundColor: item.backgroundColor } : {}}
                  >
                    {/* Tape */}
                    <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 z-10 pointer-events-none group-hover:rotate-12 transition-transform">
                      <div className="w-12 h-4 bg-yellow-100/70 border-[0.5px] border-black/10 -rotate-3"></div>
                      <div className="absolute inset-0 bg-black opacity-5"></div>
                    </div>

                    {item.type === 'image' ? (
                      <div className="relative overflow-visible">
                        <img 
                          src={item.url} 
                          crossOrigin="anonymous" 
                          className="max-w-[140px] md:max-w-[200px] pointer-events-none border-[0.5px] border-black/10"
                          style={{ width: '100%', height: 'auto', display: 'block' }}
                          draggable={false}
                        />
                      </div>
                    ) : (
                      <div className="max-w-[150px] md:max-w-[200px] p-3 pointer-events-none">
                        <p className="font-hand text-sm md:text-xl font-bold leading-tight break-words text-black">
                          {item.content}
                        </p>
                      </div>
                    )}
                    
                    {/* ON-CANVAS RESIZE HANDLE */}
                    {isSelected && (
                      <>
                        <div 
                          className="absolute -bottom-4 -right-4 w-8 h-8 bg-[#96f78a] border-2 border-black rounded-full flex items-center justify-center cursor-se-resize z-[1002] shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:scale-110 transition-transform active:scale-95"
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            setIsResizing(true);
                            const startX = e.clientX;
                            const startY = e.clientY;
                            const startScale = item.scale;
                            
                            // Get the element's bounding box for better resize calculation
                            const element = e.currentTarget.closest('.group') as HTMLElement;
                            const startWidth = element?.offsetWidth || 200;
                            
                            const onMouseMove = (moveEvent: MouseEvent) => {
                              moveEvent.preventDefault();
                              const deltaX = moveEvent.clientX - startX;
                              const deltaY = moveEvent.clientY - startY;
                              
                              // Use diagonal distance for more natural resize
                              const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
                              const direction = deltaX + deltaY > 0 ? 1 : -1;
                              
                              // Smooth resize calculation - adjust sensitivity
                              const scaleDelta = (distance * direction) / 120;
                              const newScale = Math.max(0.3, Math.min(4, startScale + scaleDelta));
                              handleScaleChange(item.id, newScale);
                            };
                            
                            const onMouseUp = () => {
                              setIsResizing(false);
                              window.removeEventListener('mousemove', onMouseMove);
                              window.removeEventListener('mouseup', onMouseUp);
                              document.body.style.cursor = '';
                              document.body.style.userSelect = '';
                            };
                            
                            document.body.style.cursor = 'se-resize';
                            document.body.style.userSelect = 'none';
                            window.addEventListener('mousemove', onMouseMove);
                            window.addEventListener('mouseup', onMouseUp);
                          }}
                        >
                          <Maximize2 size={14} className="text-black" />
                        </div>
                        {/* Scale indicator during resize */}
                        {isResizing && (
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-black text-white px-2 py-1 rounded text-xs font-bold z-[1003] whitespace-nowrap">
                            {Math.round(item.scale * 100)}%
                          </div>
                        )}
                      </>
                    )}

                    {/* Delete */}
                    <button 
                      onClick={(e) => { e.stopPropagation(); setItems(items.filter(i => i.id !== item.id)); }}
                      className="absolute -top-4 -right-4 p-1.5 bg-black text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity z-[1001]"
                    ><X size={12} /></button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* HUD */}
        <div className="mt-8 px-10 py-4 bg-white border-[1px] border-black shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] flex items-center gap-10">
           <ScribbleHint color="#b794f4" className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
             <Move size={16} /> Drag items freely
           </ScribbleHint>
           <div className="w-2 h-2 bg-black rounded-full"></div>
           <ScribbleHint color="#96f78a" className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
             <Maximize2 size={16} /> Resize from corner handle
           </ScribbleHint>
           <div className="w-2 h-2 bg-black rounded-full"></div>
           <ScribbleHint color="#b794f4" className="text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
             <Upload size={16} /> Drag & Drop local images
           </ScribbleHint>
        </div>
      </main>
    </div>
  );
};

export default App;
