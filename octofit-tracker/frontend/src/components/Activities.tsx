import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Activity = { type: string; minutes: number; points: number };

export default function Activities() {
  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    getJson<{ activities: Activity[] }>('/api/activities')
      .then((data) => setActivities(data.activities))
      .catch(() => setError('Unable to load activities.'));
  }, []);
  return <section className="card h-100"><div className="card-body">
    <h2 className="h4">Activities</h2>
    {error ? <p role="alert" className="alert alert-danger">{error}</p> : activities === null ? <p role="status">Loading activities...</p> : activities.length === 0 ? <p>No activities found.</p> :
      <ul className="list-group list-group-flush">{activities.map((activity, index) => <li className="list-group-item" key={index}>{activity.type} - {activity.minutes} minutes - {activity.points} points</li>)}</ul>}
  </div></section>;
}
