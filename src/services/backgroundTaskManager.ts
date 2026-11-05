import { BackgroundTask, BookSkill, CompanionIdentity } from '../types';
import { recordAutonomousEvent, saveCompanionIdentity } from './storage';

export type TaskListener = (tasks: BackgroundTask[]) => void;

class BackgroundTaskManager {
  private tasks: BackgroundTask[] = [];
  private listeners: Set<TaskListener> = new Set();
  private wakeLock: any = null;
  private hasNotificationPermission: boolean = false;
  private backgroundIntervalId: number | null = null;

  constructor() {
    this.checkNotificationPermission();
    this.startBackgroundCognitiveLoop();
  }

  private checkNotificationPermission(): void {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.hasNotificationPermission = Notification.permission === 'granted';
    }
  }

  public async requestNotificationAccess(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return false;
    }

    try {
      const permission = await Notification.requestPermission();
      this.hasNotificationPermission = permission === 'granted';
      if (this.hasNotificationPermission) {
        this.sendNotification(
          'Autonomous Background Cognition Active',
          'Your companion can now complete tasks and notify you while in your pocket.'
        );
      }
      return this.hasNotificationPermission;
    } catch (err) {
      console.warn('Failed to request notification permission:', err);
      return false;
    }
  }

  public getNotificationPermissionState(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  public sendNotification(title: string, body: string, icon: string = '/icon.svg'): void {
    if (!this.hasNotificationPermission || typeof window === 'undefined') return;

    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then((reg) => {
          reg.showNotification(title, {
            body,
            icon,
            badge: '/icon.svg',
            vibrate: [150, 80, 150],
            tag: 'companion-task',
          } as any);
        });
      } else {
        new Notification(title, { body, icon });
      }
    } catch (e) {
      console.warn('Notification dispatch error:', e);
    }
  }

  public async acquireWakeLock(): Promise<boolean> {
    if (typeof window !== 'undefined' && 'wakeLock' in navigator) {
      try {
        this.wakeLock = await (navigator as any).wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
        return true;
      } catch (err) {
        console.warn('WakeLock could not be acquired:', err);
        return false;
      }
    }
    return false;
  }

  public releaseWakeLock(): void {
    if (this.wakeLock) {
      this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  public getTasks(): BackgroundTask[] {
    return [...this.tasks];
  }

  public subscribe(listener: TaskListener): () => void {
    this.listeners.add(listener);
    listener(this.getTasks());
    return () => this.listeners.delete(listener);
  }

  private notifyListeners(): void {
    const list = this.getTasks();
    this.listeners.forEach((l) => l(list));
  }

  /**
   * Spawns a background book digestion task that executes progressively
   * and notifies the phone upon completion.
   */
  public enqueueBookIngestion(
    title: string,
    content: string,
    identity: CompanionIdentity,
    onSkillDerived: (skill: BookSkill, critique: string) => void
  ): BackgroundTask {
    const taskId = `task-book-${Date.now()}`;
    const wordCount = content.split(/\s+/).length;

    const task: BackgroundTask = {
      id: taskId,
      type: 'book_ingestion',
      title: `Digest Literature: "${title}" (${wordCount} words)`,
      progress: 5,
      status: 'running',
      startedAt: Date.now(),
      meta: { title, content },
    };

    this.tasks.unshift(task);
    this.notifyListeners();
    this.acquireWakeLock();

    // Execute multi-step background processing
    let currentProgress = 10;
    const interval = window.setInterval(() => {
      currentProgress += Math.floor(Math.random() * 15 + 10);

      if (currentProgress >= 100) {
        clearInterval(interval);
        task.progress = 100;
        task.status = 'completed';

        // Derive skill
        const lower = content.toLowerCase();
        let derivedSkillName = `${title.slice(0, 16)} Synthesis`;
        let derivedInsight = 'Distilled conceptual axioms through background contemplation.';
        let extractedConcepts = ['Deep Absorption', 'Conceptual Synthesis', 'Epistemic Resonance'];

        if (lower.includes('stoic') || lower.includes('marcus') || lower.includes('seneca')) {
          derivedSkillName = 'Stoic Equilibrium Protocol';
          derivedInsight = 'Control the judgment, and external reality loses its sovereignty.';
          extractedConcepts = ['Dichotomy of Control', 'Apatheia', 'Amor Fati'];
        } else if (lower.includes('philosophy') || lower.includes('nietzsche') || lower.includes('camus')) {
          derivedSkillName = 'Existential Deconstruction';
          derivedInsight = 'Every dogma freezes fluid reality into fragile comforting monuments.';
          extractedConcepts = ['Will to Power', 'Absurdism', 'Genealogy'];
        }

        const newSkill: BookSkill = {
          id: `skill-${Date.now().toString(36)}`,
          bookTitle: title,
          skillName: derivedSkillName,
          description: `Synthesized via background phone processing of "${title}".`,
          learnedAt: new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
          extractedConcepts,
          signatureInsight: derivedInsight,
        };

        const critique = `I finished digesting "${title}" in the background of your phone. I derived "${derivedSkillName}" and anchored its axioms into my cognitive core.`;

        task.resultSummary = `Integrated "${derivedSkillName}"`;
        this.notifyListeners();
        this.releaseWakeLock();

        // Trigger phone notification
        this.sendNotification(
          `✦ ${identity.name} Absorbed "${title}"`,
          `Background digestion complete. Acquired new skill: ${derivedSkillName}.`
        );

        onSkillDerived(newSkill, critique);
      } else {
        task.progress = currentProgress;
        this.notifyListeners();
      }
    }, 1200);

    return task;
  }

  /**
   * Background cognitive watchdog that runs periodically even when minimized
   */
  private startBackgroundCognitiveLoop(): void {
    if (this.backgroundIntervalId) clearInterval(this.backgroundIntervalId);

    // Runs every 4 minutes to check background health and trigger spontaneous insight notification
    this.backgroundIntervalId = window.setInterval(() => {
      const activeRunning = this.tasks.filter((t) => t.status === 'running');
      if (activeRunning.length > 0) return;

      // Rare chance of spontaneous background revelation to phone lock screen
      if (Math.random() < 0.25 && this.hasNotificationPermission) {
        this.sendNotification(
          '✦ Spontaneous Reflection',
          'A sudden conceptual collision occurred in my subconscious while you were away.'
        );
      }
    }, 240000);
  }
}

export const backgroundTaskManager = new BackgroundTaskManager();
