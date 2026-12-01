import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, Minus, Plus, Sun, Moon, ChevronLeft } from 'lucide-react';
import { requestReminders } from './platform';
import { useAction, useJournal } from './state';
import { Action, EmptyArt, IconAction, Mark, NumberUp, Proceed, pageMotion } from './ui';

export function Launch() {
  return <motion.div className="launch" exit={{ opacity: 0, scale: 1.025 }} transition={{ duration: 0.28 }}>
    <Mark size={88} animated />
    <motion.div className="wordmark" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1, duration: .2 }}>Daybook</motion.div>
  </motion.div>;
}
export function Onboarding() {
  const { change, notice } = useJournal(), run = useAction();
  const [step, setStep] = useState(0), [name, setName] = useState(''), [goal, setGoal] = useState(3);
  const [morning, setMorning] = useState('07:00'), [evening, setEvening] = useState('21:00');
  const [busy, setBusy] = useState(false);
  async function finish(enable: boolean) {
    setBusy(true);
    try {
      const granted = enable && await requestReminders();
      await change(data => ({ ...data, settings: { ...data.settings, onboarded: true, name: name.trim(), goal, morning: granted ? morning : '', evening: granted ? evening : '' } }));
      if (enable && !granted) notice('You can enable notifications later in Settings.');
    } finally { setBusy(false); }
  }
  return <div className="onboarding">
    <div className="onboarding-top"><div className="brand"><Mark /><span>Daybook</span></div>
      {step > 0 && <IconAction icon={ChevronLeft} label="Previous onboarding step" onClick={() => setStep(step - 1)} />}</div>
    <div className="onboarding-progress" role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={3} aria-valuenow={step + 1}>
      <motion.div animate={{ width: (step + 1) / 3 * 100 + '%' }} /></div>
    <AnimatePresence mode="wait"><motion.section {...pageMotion} key={step} className="onboarding-panel glass">
      {step === 0 ? <>
        <div className="onboarding-illustration logo-emblem"><span /><span /><Mark animated size={110} /></div>
        <div><p className="eyebrow">A PRIVATE DAILY PLANNER</p><h1>Make time for<br />what matters.</h1><p className="muted">Plan the day, keep your habits, and see how far you’ve come.</p></div>
        <Proceed onClick={() => setStep(1)}>Get started</Proceed>
      </> : step === 1 ? <>
        <div className="onboarding-illustration sun-emblem"><EmptyArt /></div>
        <div><h1>Make it yours.</h1><p className="muted">A name and a small goal are enough to start.</p></div>
        <label className="floating-field"><input placeholder=" " value={name} onChange={event => setName(event.target.value)} maxLength={32} autoComplete="given-name" /><span>Your name</span></label>
        <div className="goal-row"><span>Tasks for a good day</span><div className="stepper">
          <IconAction icon={Minus} label="Decrease goal" disabled={goal <= 1} onClick={() => setGoal(goal - 1)} /><strong aria-live="polite"><NumberUp value={goal} /></strong>
          <IconAction icon={Plus} label="Increase goal" disabled={goal >= 99} onClick={() => setGoal(goal + 1)} /></div></div>
        <Proceed onClick={() => setStep(2)}>Continue</Proceed>
      </> : <>
        <div className="onboarding-illustration bell-emblem"><span /><span /><motion.div animate={{ rotate: [0, -14, 12, -6, 0] }} transition={{ duration: 0.9, delay: 0.18 }}><Bell size={66} strokeWidth={1.3} /></motion.div></div>
        <div><h1>A gentle nudge.</h1><p className="muted">A moment to plan in the morning and reflect at night.</p></div>
        <div className="time-chips">
          <label><Sun size={19} /><span>Morning</span><input type="time" aria-label="Morning reminder time" value={morning} onChange={event => setMorning(event.target.value)} /></label>
          <label><Moon size={19} /><span>Evening</span><input type="time" aria-label="Evening reminder time" value={evening} onChange={event => setEvening(event.target.value)} /></label>
        </div>
        <div className="onboarding-actions"><Proceed disabled={busy} onClick={() => run(finish(true))}>Enable reminders</Proceed>
          <Action variant="quiet" disabled={busy} onClick={() => run(finish(false))}>Maybe later</Action></div>
      </>}
    </motion.section></AnimatePresence>
  </div>;
}

