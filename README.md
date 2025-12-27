# Manifest '26 🎨

A beautiful vibe coaded, AI-powered vision board application for manifesting your 2026 goals. Create stunning visual boards with drag-and-drop images, text notes, and AI-generated content powered by Google Gemini.

![Manifest '26](https://img.shields.io/badge/Manifest-2026-96f78a?style=for-the-badge)
![React](https://img.shields.io/badge/React-19.2.3-61dafb?style=for-the-badge&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-6.2-646cff?style=for-the-badge&logo=vite)

## ✨ Features

- 🎨 **AI-Powered Generation**: Generate quotes and images using Google Gemini AI
- 🖼️ **Drag & Drop**: Smooth drag-and-drop interface for images and text
- 📐 **Easy Resizing**: Intuitive resize handles with real-time feedback
- 🎭 **Multiple Backgrounds**: Choose from various aesthetic backgrounds
- 📱 **Responsive Design**: Works beautifully on desktop and mobile
- 💾 **Export**: Download your vision board as a high-quality PNG
- 🎯 **Categories**: Pre-loaded images for Fitness, Career, Travel, Wellness, and Aesthetic goals

## 🚀 Getting Started

### Prerequisites

- Node.js 18+ and npm
- Google Gemini API key ([Get one here](https://makersuite.google.com/app/apikey))

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/manifest-26.git
cd manifest-26
```

2. Install dependencies:
```bash
npm install
```

3. Create a `.env.local` file in the root directory:
```env
VITE_GEMINI_API_KEY=your_api_key_here
```

4. Start the development server:
```bash
npm run dev
```

5. Open [http://localhost:3000](http://localhost:3000) in your browser.

## 📁 Project Structure

```
manifest-26/
├── src/
│   ├── components/          # React components
│   │   ├── ManifestTitle.tsx
│   │   └── ScribbleHint.tsx
│   ├── constants/           # Constants and configuration
│   │   └── index.ts
│   ├── services/            # API services
│   │   └── geminiService.ts
│   ├── types/               # TypeScript type definitions
│   │   └── index.ts
│   ├── App.tsx              # Main application component
│   ├── main.tsx             # Application entry point
│   └── vite-env.d.ts        # Vite environment types
├── index.html               # HTML template
├── package.json
├── tsconfig.json
├── vite.config.ts
└── vercel.json             
```

## 🛠️ Tech Stack

- **React 19.2.3** - UI library
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **Framer Motion** - Smooth animations
- **Tailwind CSS** - Styling (via CDN)
- **Google Gemini AI** - AI content generation
- **html-to-image** - Export functionality

## 📝 Available Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run preview` - Preview production build

## 🚢 Deployment

### Vercel

1. Push your code to GitHub
2. Import the project in [Vercel](https://vercel.com)
3. Add environment variable `VITE_GEMINI_API_KEY` in project settings
4. Deploy!

The project includes a `vercel.json` configuration file for optimal deployment.

## 🎯 Usage

1. **Add Images**: Click on images from the Asset Store or upload your own
2. **Add Text**: Type your mantras and press Enter
3. **AI Magic**: Describe your vibe and let AI generate a complete board
4. **Customize**: Drag items around, resize them, change backgrounds
5. **Export**: Click "EXPORT MY VISION" to download your board

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the project
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

## 🙏 Acknowledgments

- [Google Gemini](https://deepmind.google/technologies/gemini/) for AI capabilities
- [Unsplash](https://unsplash.com) for beautiful stock images
- [Lucide Icons](https://lucide.dev) for icons

## 📧 Contact

For questions or suggestions, please open an issue on GitHub.

---

Made with ❤️ for manifesting your best year yet!
