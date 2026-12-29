import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {applyThemeToDocument, loadThemePreferences} from './utils/theme';

applyThemeToDocument(loadThemePreferences());

createRoot(document.getElementById('root')!).render(<App />);
