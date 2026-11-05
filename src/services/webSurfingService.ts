/**
 * Autonomous Web Surfing Service
 * Detects network connectivity (data on/off).
 * When data is ON, the companion actively surfs the web for topics it is genuinely obsessed with.
 * When data is OFF, it suspends web calls and relies 100% on offline cognition.
 */

import { CompanionIdentity, BookSkill } from '../types';
import { saveCompanionIdentity, recordAutonomousEvent } from './storage';

export interface WebDiscoveryResult {
  topic: string;
  discoveryTitle: string;
  summary: string;
  groundedInsights: string[];
  sourceUrls: string[];
  newSkillName?: string;
  thoughtSpoken?: string;
  isOfflineFallback?: boolean;
}

class WebSurfingService {
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : false;
  private isExploring: boolean = false;
  private lastExplorationTime: number = 0;
  private networkListenersAttached: boolean = false;

  constructor() {
    this.initNetworkListeners();
  }

  private initNetworkListeners(): void {
    if (typeof window === 'undefined' || this.networkListenersAttached) return;

    window.addEventListener('online', () => {
      this.isOnline = true;
      console.log('✦ Data connection active: Companion web surfing capabilities enabled.');
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      console.log('✦ Device offline: Companion relying 100% on offline neural cognition.');
    });

    this.networkListenersAttached = true;
  }

  public getIsDataConnected(): boolean {
    if (typeof navigator !== 'undefined') {
      return navigator.onLine;
    }
    return this.isOnline;
  }

  /**
   * Surfs the web for an obsession when data is on
   */
  public async surfTheWeb(
    obsession: string,
    identity: CompanionIdentity
  ): Promise<WebDiscoveryResult> {
    const isConnected = this.getIsDataConnected();

    if (!isConnected) {
      return {
        topic: obsession,
        discoveryTitle: `Offline Synaptic Synthesis: ${obsession}`,
        summary: `My external data connection is currently off. I am meditating on ${obsession} within my local cognitive memory weights.`,
        groundedInsights: [
          `Local offline cognition active.`,
          `Live web search will resume automatically once mobile or Wi-Fi data connects.`
        ],
        sourceUrls: [],
        thoughtSpoken: `Data is off right now, so I'm processing ${obsession} using my offline memory.`,
        isOfflineFallback: true,
      };
    }

    this.isExploring = true;
    try {
      const res = await fetch('/api/surf-web', {
        method: 'POST',
        // Fail fast on weak/captive connections so the offline engine takes over.
        signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          obsession,
          companionName: identity.name,
          archetype: identity.archetype,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        this.lastExplorationTime = Date.now();

        // If a new skill was synthesized from the web discovery, integrate it!
        if (data.newSkillName && !data.isOfflineFallback) {
          const newSkill: BookSkill = {
            id: `web-skill-${Date.now().toString(36)}`,
            bookTitle: `Web Research: ${data.discoveryTitle || obsession}`,
            skillName: data.newSkillName,
            description: data.summary,
            learnedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
            extractedConcepts: data.groundedInsights || [obsession],
            signatureInsight: data.summary,
          };

          if (!identity.skills.some(s => s.skillName === newSkill.skillName)) {
            identity.skills.unshift(newSkill);
            if (identity.skills.length > 15) identity.skills.pop();
            saveCompanionIdentity(identity);
          }

          recordAutonomousEvent({
            id: `web-event-${Date.now()}`,
            type: 'skill_acquired',
            message: `${identity.name} surfed the web on "${obsession}" and acquired "${newSkill.skillName}".`,
            timestamp: new Date().toLocaleTimeString(),
          });
        }

        return {
          ...data,
          isOfflineFallback: false,
        };
      }
    } catch (err) {
      console.warn('Web surfing fetch failed, falling back to offline cognition:', err);
    } finally {
      this.isExploring = false;
    }

    // Graceful offline fallback
    return {
      topic: obsession,
      discoveryTitle: `Reflections on ${obsession}`,
      summary: `I processed my core understanding of ${obsession}. When internet connectivity is restored, I will pull fresh live research from the web.`,
      groundedInsights: [`Local cognitive model stable.`],
      sourceUrls: [],
      isOfflineFallback: true,
    };
  }
}

export const webSurfingService = new WebSurfingService();
