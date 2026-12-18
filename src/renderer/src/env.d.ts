/// <reference types="vite/client" />
import type { PopAIAPI } from '@shared/types';

declare global {
  interface Window {
    popai: PopAIAPI;
  }
}

export {};
