import { mount } from 'svelte';
// Self-hosted fonts (Thai + Latin subsets only): Prompt for headings, IBM Plex Sans Thai for body text
import '@fontsource/prompt/thai-600.css';
import '@fontsource/prompt/latin-600.css';
import '@fontsource/ibm-plex-sans-thai/thai-400.css';
import '@fontsource/ibm-plex-sans-thai/latin-400.css';
import '@fontsource/ibm-plex-sans-thai/thai-600.css';
import '@fontsource/ibm-plex-sans-thai/latin-600.css';
import './app.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
