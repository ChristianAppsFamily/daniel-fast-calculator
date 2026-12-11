declare module 'react-native-confetti-cannon' {
  import type { Component } from 'react';

  export interface ConfettiCannonProps {
    count: number;
    origin: { x: number; y: number };
    explosionSpeed?: number;
    fallSpeed?: number;
    colors?: string[];
    fadeOut?: boolean;
    autoStart?: boolean;
    autoStartDelay?: number;
    onAnimationStart?: () => void;
    onAnimationEnd?: () => void;
    testID?: string;
  }

  export default class ConfettiCannon extends Component<ConfettiCannonProps> {
    start(): void;
    stop(): void;
    resume(): void;
  }
}
