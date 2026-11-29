// Animated SVG artwork for the stories that use the new exercise screen (SceneExercise.jsx).
// The SVGs are cut from Giovanni's Figma export: every part that moves has a class (cd-elena, cd-tommaso,
// cd-head, cd-boxes, cd-pencil, cd-thought ...), the movements themselves are in SceneExercise.css.
//
// New story with art: export the Figma frame as SVG, cut it into scene + one SVG per option, put the files in
// src/assets/stories/<story_id>/ and add an entry here. "speaker"/"actor" = the class of the character in the SVG.
import closedDoorScene from '../assets/stories/the_closed_door/scene.svg?raw';
import closedDoorA from '../assets/stories/the_closed_door/option_A.svg?raw';
import closedDoorB from '../assets/stories/the_closed_door/option_B.svg?raw';
import closedDoorC from '../assets/stories/the_closed_door/option_C.svg?raw';

export const STORY_ART = {
  the_closed_door: {
    speakerClass: 'elena', // who says the hidden request
    actorClass: 'tommaso', // who does what the child chose
    scenes: {
      boxes_at_the_door: {
        scene: closedDoorScene,
        options: { A: closedDoorA, B: closedDoorB, C: closedDoorC },
      },
    },
  },
};

export function artFor(storyId, sceneId) {
  const story = STORY_ART[storyId];
  if (!story) return null;
  const scene = story.scenes[sceneId];
  return scene ? { ...scene, speakerClass: story.speakerClass, actorClass: story.actorClass } : null;
}
