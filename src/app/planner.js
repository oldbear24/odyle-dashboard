// The Odyle planner (XI, /planner, planner.js): what the player picked for the open tab, the
// account's own runs and characters, and the redraws. What is typed here stays in the tab.
import { state, leaveRoomTopic, clearRoom } from './state.js';
import { pb } from './server.js';
import { announce, keepingDrafts } from './ui.js';
import { onData, onSubmit, onChange } from './actions.js';
import { plannerPart } from './parts.js';
import { shell } from './shell.js';
import { timestamp } from '../model.js';

let data = null,
  failed = false,
  drawn = '';
const nothingPicked = () => ({ character: '', target: 0, reserve: 0, rewards: [], include: new Set() });
let choice = nothingPicked(),
  rewardNumber = 0;

// The plan and the choice belong to the account, not to the next one signing in here.
export function forgetPlanner() {
  data = null;
  failed = false;
  choice = nothingPicked();
}

const characters = () => state.characters.filter(c => c.characterName);
// Everything the views need, worked out from the choice and what the server listed.
function worked() {
  const page = plannerPart.loaded(),
    now = Date.now() + state.serverOffset;
  if (!data) return { data, characters: [], choice, now, perCube: state.perCube, failed };
  const own = characters();
  if (!own.some(c => c.id === choice.character)) choice.character = page.firstCharacter(own, now)?.id || '';
  if (!choice.target) choice.target = page.dateChoices(now, data.resets).reset;
  const character = own.find(c => c.id === choice.character) || null;
  const open = page.openRuns(data.runs, data.spends, now),
    { counted, unsure } = character ? page.runsOf(character.id, open, choice.include) : { counted: [], unsure: [] };
  const plan =
    character &&
    page.planOf({
      character,
      now,
      target: choice.target,
      reserve: choice.reserve,
      runs: counted,
      rewards: choice.rewards,
      rules: data.clock,
      // The account's record hears of a new end first (session.js ownNews).
      membershipUntil: pb.authStore.record?.membershipUntil || data.membershipUntil,
    });
  return {
    data,
    characters: own,
    character,
    choice,
    now,
    perCube: data.odylePerCube || state.perCube,
    paused: Boolean(data.clock?.paused),
    plan,
    unsure,
    failed,
  };
}
const listed = () =>
  characters()
    .map(c => c.id + c.characterName)
    .join();
export function plannerRender() {
  const page = plannerPart.loaded();
  if (!page) return;
  shell(page.plannerView(worked()), 'planner');
  drawn = listed();
}
// Draws the plan again as time passes and readings come; the forms stay as they are being filled.
export function plannerRedraw(say = false) {
  const page = plannerPart.loaded(),
    result = document.querySelector('#planner-result'),
    scenario = document.querySelector('#planner-scenario');
  if (!page) return;
  if (!result || !scenario || drawn !== listed()) return keepingDrafts(plannerRender);
  const all = worked(),
    parts = [
      [result, page.plannerResult(all)],
      [scenario, page.plannerScenario(all)],
    ].filter(([el, html]) => el.plannerHtml !== html);
  if (parts.length)
    keepingDrafts(() => {
      for (const [el, html] of parts) {
        el.innerHTML = html;
        el.plannerHtml = html;
      }
    });
  if (say && all.plan) announce(page.answerText(all.plan, all.perCube));
}
export async function loadPlanner() {
  try {
    const [answer, own] = await Promise.all([
      pb.send('/api/odyle/planner', { requestKey: 'planner' }),
      pb.collection('characters').getFullList({ sort: 'created', requestKey: 'planner-characters' }),
    ]);
    data = answer;
    failed = false;
    Object.assign(state, {
      characters: own,
      charactersKnown: true,
      perCube: answer.odylePerCube || state.perCube,
      clockRules: answer.clock || state.clockRules,
    });
    if (answer.serverNow) state.serverOffset = Date.parse(answer.serverNow) - Date.now();
  } catch (error) {
    failed = !data;
    throw error;
  }
}
export async function plannerPage(ticket) {
  await leaveRoomTopic();
  clearRoom();
  // The page (planner.js) loads with its first visit.
  await plannerPart();
  if (ticket !== state.navigation) return;
  plannerRender();
  try {
    await loadPlanner();
  } finally {
    if (ticket === state.navigation) plannerRender();
  }
}

const fields = {
  character: el => {
    choice.character = el.value;
    // Runs counted anyway were counted for the character before.
    choice.include = new Set();
  },
  target: el => {
    choice.target = timestamp(el.value) || 0;
    // Emptied, the field takes the weekly reset again.
    if (!choice.target) return plannerRender();
  },
  reserve: el => {
    choice.reserve = Math.min(9999, Math.max(0, Math.trunc(Number(el.value) || 0)));
    if (el.value !== String(choice.reserve)) el.value = choice.reserve;
  },
};
onChange({
  plannerField: el => {
    fields[el.dataset.plannerField]?.(el);
    plannerRedraw(true);
  },
  plannerInclude: el => {
    if (el.checked) choice.include.add(el.dataset.plannerInclude);
    else choice.include.delete(el.dataset.plannerInclude);
    plannerRedraw(true);
  },
});
onData({
  plannerDate: el => {
    const page = plannerPart.loaded(),
      field = document.querySelector('#planner-form [name="target"]');
    choice.target = page.dateChoices(Date.now() + state.serverOffset, data?.resets)[el.dataset.plannerDate];
    if (field) field.value = page.localInput(choice.target);
    plannerRedraw(true);
  },
  plannerDrop: el => {
    choice.rewards = choice.rewards.filter(r => r.id !== el.dataset.plannerDrop);
    // The form is open again once there is room for another.
    plannerRender();
    document.querySelector('#planner-reward-form [name="amount"]')?.focus();
  },
});
onSubmit({
  // Enter in a field: the change was taken as it happened.
  'planner-form': () => plannerRedraw(),
  'planner-reward-form': (form, { amount, at }) => {
    const value = Math.trunc(Number(amount)),
      time = timestamp(at);
    if (!(value >= 1 && value <= 2000)) throw new Error('Type 1 to 2,000 Odyle.');
    if (!Number.isFinite(time)) throw new Error('Choose when you expect it.');
    choice.rewards = [...choice.rewards, { id: String(++rewardNumber), amount: value, at: time }].sort(
      (a, b) => a.at - b.at,
    );
    plannerRender();
    document.querySelector('#planner-reward-form [name="amount"]')?.focus();
  },
});
