import { useEffect, useState } from 'react';
import { api } from '../api';
import TherapistLayout from './TherapistLayout';
import { CATEGORIES, localCategory } from '../data/activities';
import { useLanguage } from '../utils/i18n';
import { sceneName } from '../utils/therapist';
import '../styles/TherapistActivities.css';

// The activities and their exercises (Figma 645:875). Only Hidden requests has exercises for now: the scenes of
// "The secret message", read from the backend (GET /api/stories). The page is read-only: "Add exercise",
// "Save changes", the drag handles and "Support" are shown as in the design but do nothing yet.
// "Preview exercise" plays the story as a guest (nothing is saved) and comes back here.

const icon = (name) => `/resources/therapist/${name}.svg`;

const TEXT = {
  en: {
    eyebrow: 'YOUR PRACTICE', title: 'Activities', subtitle: 'Choose an activity and make the exercises your own.',
    selected: 'Selected', add: 'Add exercise', exercises: 'Exercises', count: (n) => `${n} ${n === 1 ? 'exercise' : 'exercises'}`,
    empty: 'No exercises in this activity yet.', drag: 'Drag the handles to change the order.',
    personalize: 'Personalize exercise', support: 'Support: Guided', exerciseTitle: 'Exercise title',
    situation: 'Situation & question', says: 'says', meaning: 'Expected meaning', preview: 'Preview exercise', save: 'Save changes',
  },
  it: {
    eyebrow: 'IL TUO STUDIO', title: 'Attività', subtitle: 'Scegli un’attività e rendi tuoi gli esercizi.',
    selected: 'Selezionata', add: 'Aggiungi esercizio', exercises: 'Esercizi', count: (n) => `${n} ${n === 1 ? 'esercizio' : 'esercizi'}`,
    empty: 'Ancora nessun esercizio in questa attività.', drag: 'Trascina le maniglie per cambiare l’ordine.',
    personalize: 'Personalizza l’esercizio', support: 'Supporto: Guidato', exerciseTitle: 'Titolo dell’esercizio',
    situation: 'Situazione e domanda', says: 'dice', meaning: 'Significato atteso', preview: 'Anteprima esercizio', save: 'Salva modifiche',
  },
};

export default function TherapistActivities({ session, onNavigate, onLogout, onPreview }) {
  const lang = useLanguage();
  const t = TEXT[lang];
  const [stories, setStories] = useState(null);
  const [error, setError] = useState('');
  const [categoryId, setCategoryId] = useState(CATEGORIES[0].id);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    api(`/api/stories?language=${lang}`)
      .then((d) => setStories(d.stories))
      .catch((e) => (e.status === 401 ? onLogout() : setError(e.message)));
  }, [onLogout, lang]);

  const category = localCategory(CATEGORIES.find((c) => c.id === categoryId), lang);
  const exercises = (stories || [])
    .filter((s) => s.category === categoryId)
    .flatMap((s) => s.exercises.map((e) => ({ ...e, storyId: s.id })));
  const exercise = exercises[selected] || null;

  const choose = (id) => { setCategoryId(id); setSelected(0); };

  return (
    <TherapistLayout active="activities" session={session} onNavigate={onNavigate} onLogout={onLogout}>
      <div className="ta">
        <header>
          <p className="tl-eyebrow">{t.eyebrow}</p>
          <h1 className="tl-title">{t.title}</h1>
          <p className="tl-subtitle">{t.subtitle}</p>
        </header>

        {error && <p className="tl-error">{error}</p>}

        <div className="ta-library">
          {CATEGORIES.map((raw) => {
            const c = localCategory(raw, lang);
            const isSelected = c.id === categoryId;
            return (
              <button key={c.id} type="button" className="ta-category" aria-pressed={isSelected} onClick={() => choose(c.id)}>
                <span className="ta-category-top">
                  <img className="ta-category-icon" src={c.icon} alt="" />
                  {isSelected
                    ? <span className="ta-selected"><img src={icon('check')} alt="" />{t.selected}</span>
                    : <img className="ta-open" src={icon('arrow-up-right')} alt="" />}
                </span>
                <span className="ta-category-title">{c.title}</span>
                <span className="ta-category-text">{c.description}</span>
              </button>
            );
          })}
        </div>

        <section className="ta-workspace" aria-label={category.title}>
          <div className="ta-heading">
            <div>
              <h2 className="tl-heading">{category.title}</h2>
              <p className="ta-tagline">{category.tagline || category.description}</p>
            </div>
            <span className="ta-pink"><img src={icon('plus')} alt="" />{t.add}</span>
          </div>

          <div className="ta-body">
            <div className="ta-list">
              <p className="ta-list-head">
                <span>{t.exercises}</span>
                <span>{t.count(exercises.length)}</span>
              </p>
              {stories && exercises.length === 0 && <p className="ta-empty">{t.empty}</p>}
              {exercises.map((e, i) => (
                <button key={`${e.storyId}-${e.id}`} type="button" className="ta-exercise" aria-pressed={i === selected}
                  onClick={() => setSelected(i)}>
                  <img src={icon('grip-vertical')} alt="" />
                  <span className="ta-exercise-text">
                    <span className="ta-exercise-title">{sceneName(e.id)}</span>
                    <span className="ta-exercise-sub">{e.speaker}: “{e.quote}”</span>
                  </span>
                  <img src={icon(i === selected ? 'pencil' : 'chevron-right')} alt="" />
                </button>
              ))}
              {exercises.length > 0 && <p className="ta-hint">{t.drag}</p>}
            </div>

            <div className="ta-editor">
              <div className="ta-editor-head">
                <p className="ta-editor-title">{t.personalize}</p>
                <span className="ta-support">{t.support}<img src={icon('chevron-down-15')} alt="" /></span>
              </div>
              {exercise ? (
                <>
                  <Field label={t.exerciseTitle}>{sceneName(exercise.id)}</Field>
                  <Field label={t.situation} tall>
                    {exercise.situation} {exercise.speaker} {t.says}, “{exercise.quote}”<br />{exercise.question}
                  </Field>
                  <Field label={t.meaning}>{exercise.hidden_meaning}</Field>
                  <div className="ta-actions">
                    <button type="button" className="ta-preview" onClick={() => onPreview(exercise.storyId)}>
                      <img src={icon('play')} alt="" />{t.preview}
                    </button>
                    <span className="ta-pink">{t.save}</span>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </section>
      </div>
    </TherapistLayout>
  );
}

function Field({ label, tall = false, children }) {
  return (
    <div className="ta-field">
      <p className="ta-field-label">{label}</p>
      <p className={`ta-field-box${tall ? ' is-tall' : ''}`}>{children}</p>
    </div>
  );
}
