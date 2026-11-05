import React, { useEffect, useState } from 'react';
import { BackgroundTask } from '../types';
import { backgroundTaskManager } from '../services/backgroundTaskManager';
import { Bell, BellOff, Cpu, CheckCircle2, Clock, X, Smartphone, Sparkles } from 'lucide-react';

interface BackgroundTasksModalProps {
  isOpen: boolean;
  onClose: () => void;
  companionName: string;
}

export const BackgroundTasksModal: React.FC<BackgroundTasksModalProps> = ({
  isOpen,
  onClose,
  companionName,
}) => {
  const [tasks, setTasks] = useState<BackgroundTask[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');

  useEffect(() => {
    const unsubscribe = backgroundTaskManager.subscribe((updated) => {
      setTasks(updated);
    });
    setPermission(backgroundTaskManager.getNotificationPermissionState());
    return () => unsubscribe();
  }, []);

  if (!isOpen) return null;

  const handleEnableNotifications = async () => {
    const granted = await backgroundTaskManager.requestNotificationAccess();
    setPermission(granted ? 'granted' : 'denied');
  };

  const handleTestPing = () => {
    backgroundTaskManager.sendNotification(
      `✦ ${companionName} is Vigilant`,
      'Background cognitive execution is active on your device.'
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs animate-fade-in">
      <div className="relative w-full max-w-md rounded-2xl bg-slate-950/95 border border-slate-800 p-5 shadow-2xl text-slate-100 flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-cyan-950 text-cyan-400 border border-cyan-800/60">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wide text-white uppercase font-mono">
                Background Phone Cognition
              </h2>
              <p className="text-[11px] text-slate-400">
                Tasks {companionName} executes while minimized or locked.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Phone Notification Status Banner */}
        <div className="mt-3.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {permission === 'granted' ? (
              <Bell className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <BellOff className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            <div className="min-w-0">
              <span className="text-xs font-semibold block text-slate-200">
                {permission === 'granted'
                  ? 'Phone Lock Screen Alerts Active'
                  : 'Phone Alerts Dormant'}
              </span>
              <span className="text-[10px] text-slate-400 truncate block">
                {permission === 'granted'
                  ? 'Notifies phone when literature digestion finishes'
                  : 'Allow alerts to receive task completion notifications'}
              </span>
            </div>
          </div>

          {permission !== 'granted' ? (
            <button
              onClick={handleEnableNotifications}
              className="px-2.5 py-1 rounded-lg text-xs font-mono font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shrink-0 shadow-sm transition"
            >
              Enable
            </button>
          ) : (
            <button
              onClick={handleTestPing}
              className="px-2 py-1 rounded-lg text-[10px] font-mono text-cyan-300 bg-cyan-950/60 border border-cyan-800/50 hover:bg-cyan-900/60 shrink-0 transition"
            >
              Test Ping
            </button>
          )}
        </div>

        {/* Active & Completed Tasks List */}
        <div className="mt-4 flex-1 overflow-y-auto space-y-2.5 pr-1">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Current Task Queue ({tasks.length})
          </div>

          {tasks.length === 0 ? (
            <div className="text-center py-8 text-slate-500 text-xs font-mono">
              <Clock className="w-6 h-6 mx-auto mb-2 opacity-40 text-cyan-400" />
              No background tasks in flight. Feed literature to dispatch a background digestion task.
            </div>
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                className="p-3 rounded-xl bg-slate-900/80 border border-slate-800/80 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {task.status === 'running' ? (
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span className="text-xs font-medium text-slate-200 truncate">
                      {task.title}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded border shrink-0 ${
                      task.status === 'running'
                        ? 'bg-cyan-950 text-cyan-300 border-cyan-800'
                        : 'bg-emerald-950 text-emerald-300 border-emerald-800'
                    }`}
                  >
                    {task.status === 'running' ? `${task.progress}%` : 'Done'}
                  </span>
                </div>

                {task.status === 'running' && (
                  <div className="w-full bg-slate-800 h-1 rounded-full overflow-hidden">
                    <div
                      className="bg-cyan-400 h-full rounded-full transition-all duration-300"
                      style={{ width: `${task.progress}%` }}
                    />
                  </div>
                )}

                {task.resultSummary && (
                  <div className="text-[11px] font-mono text-cyan-300 bg-cyan-950/30 p-1.5 rounded border border-cyan-900/40">
                    ✦ {task.resultSummary}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-mono text-slate-500">
          <span className="flex items-center gap-1">
            <Cpu className="w-3 h-3 text-cyan-400" />
            Runs persistently in Android WebWorker
          </span>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg text-xs font-mono text-slate-300 hover:text-white bg-slate-900 border border-slate-800 transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
