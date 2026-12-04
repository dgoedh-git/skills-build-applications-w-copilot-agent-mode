import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') throw httpError(400, 'Invalid activity');
  const body = input as Record<string, unknown>;
  if (!isObjectId(body.userId) || !isObjectId(body.teamId)) throw httpError(400, 'Valid userId and teamId are required');
  if (typeof body.type !== 'string' || !body.type.trim()) throw httpError(400, 'Activity type is required');
  if (typeof body.minutes !== 'number' || !Number.isFinite(body.minutes) || body.minutes < 1) throw httpError(400, 'Minutes must be a positive number');
  const [user, team] = await Promise.all([
    User.findById(body.userId),
    Team.findById(body.teamId),
  ]);
  if (!user || !team) throw httpError(404, 'User or team not found');
  const points = typeof body.points === 'number' && body.points >= 0 ? body.points : body.minutes;
  const occurredAt = body.occurredAt ? new Date(String(body.occurredAt)) : new Date();
  if (Number.isNaN(occurredAt.getTime())) throw httpError(400, 'Invalid occurredAt date');
  return Activity.create({
    user: user._id,
    team: team._id,
    type: body.type.trim(),
    minutes: body.minutes,
    points,
    occurredAt,
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') throw httpError(400, 'Invalid team');
  const body = input as Record<string, unknown>;
  if (typeof body.name !== 'string' || !body.name.trim()) throw httpError(400, 'Team name is required');
  if (typeof body.mascot !== 'string' || !body.mascot.trim()) throw httpError(400, 'Team mascot is required');
  const memberIds = body.members === undefined ? [] : body.members;
  if (!Array.isArray(memberIds) || memberIds.some((id) => !isObjectId(id))) throw httpError(400, 'Invalid team members');
  const members = await User.find({ _id: { $in: memberIds } }).select('_id');
  if (members.length !== memberIds.length) throw httpError(404, 'One or more team members were not found');
  const team = await Team.create({ name: body.name.trim(), mascot: body.mascot.trim(), members: members.map((member) => member._id) });
  await User.updateMany({ _id: { $in: members.map((member) => member._id) } }, { $set: { team: team._id } });
  return team;
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    { $group: { _id: '$team', totalPoints: { $sum: '$points' } } },
  ]);
  const teams = await Team.find({ _id: { $in: totals.map((entry) => entry._id) } }).lean();
  const ranked = totals
    .map((entry) => {
      const team = teams.find((candidate) => candidate._id.toString() === entry._id.toString());
      return team ? { teamName: team.name, totalPoints: entry.totalPoints } : null;
    })
    .filter((entry): entry is { teamName: string; totalPoints: number } => entry !== null)
    .sort((a, b) => b.totalPoints - a.totalPoints || a.teamName.localeCompare(b.teamName))
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
  return ranked;
}

export async function suggestWorkouts(userEmail: string) {
  const user = await User.findOne({ email: userEmail.toLowerCase() });
  if (!user) throw httpError(404, 'User not found');
  const recentTypes = await Activity.find({ user: user._id }).distinct('type');
  const focus = recentTypes.some((type) => /run|walk|cycle/i.test(type))
    ? 'endurance'
    : (user.fitnessGoal || 'strength');
  const workout = await Workout.findOne({ focus }).lean();
  if (workout) {
    return [{ ...workout, reason: `Matches your ${recentTypes.join(', ') || user.fitnessGoal} activity pattern` }];
  }
  const fallback = await Workout.findOne({}).lean();
  return fallback ? [{ ...fallback, reason: 'Suggested as an activity matching your fitness goal' }] : [];
}

export { User };
