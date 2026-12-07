import React, { useState, useEffect } from 'react';

function getAuthHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const savedUser = localStorage.getItem('clubevents_user');
  if (savedUser) {
    try {
      const userObj = JSON.parse(savedUser);
      if (userObj && userObj.id) {
        headers['x-user-id'] = String(userObj.id);
        headers['x-session-id'] = `user-session-${userObj.id}`;
      }
    } catch (e) {}
  }
  return headers;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [currentScreen, setCurrentScreen] = useState('events'); // 'events', 'login', 'create-club', 'create-event', 'event-details', 'my-registrations', 'profile'
  const [selectedEventId, setSelectedEventId] = useState(null);
  const [selectedClubId, setSelectedClubId] = useState(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('clubevents_user');
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser));
      } catch (e) {
        localStorage.removeItem('clubevents_user');
      }
    }
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('clubevents_user', JSON.stringify(userData));
    setCurrentScreen('events');
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', headers: getAuthHeaders() });
    } catch (err) {}
    setUser(null);
    localStorage.removeItem('clubevents_user');
    setCurrentScreen('login');
  };

  return (
    <div>
      <header>
        <h1><a href="#events" onClick={(e) => { e.preventDefault(); setCurrentScreen('events'); }} style={{ color: 'inherit', textDecoration: 'none' }}>Club Events</a></h1>
        <nav>
          <button className={currentScreen === 'events' ? 'active' : ''} onClick={() => setCurrentScreen('events')}>Browse Events</button>
          <button className={currentScreen === 'clubs' || currentScreen === 'club-details' ? 'active' : ''} onClick={() => setCurrentScreen('clubs')}>Browse Clubs</button>
          {user ? (
            <>
              <button className={currentScreen === 'create-club' ? 'active' : ''} onClick={() => setCurrentScreen('create-club')}>Create Club</button>
              <button className={currentScreen === 'create-event' ? 'active' : ''} onClick={() => setCurrentScreen('create-event')}>Create Event</button>
              <button className={currentScreen === 'my-registrations' ? 'active' : ''} onClick={() => setCurrentScreen('my-registrations')}>My Registrations</button>
              <button className={currentScreen === 'profile' ? 'active' : ''} onClick={() => setCurrentScreen('profile')}>Profile ({user.email})</button>
              <button onClick={handleLogout}>Sign Out</button>
            </>
          ) : (
            <button className={currentScreen === 'login' ? 'active' : ''} onClick={() => setCurrentScreen('login')}>Sign In / Register</button>
          )}
        </nav>
      </header>
      <main className="container">
        {currentScreen === 'login' && <LoginScreen onLogin={handleLogin} />}
        {currentScreen === 'events' && <EventsListScreen user={user} onSelectEvent={(id) => { setSelectedEventId(id); setCurrentScreen('event-details'); }} />}
        {currentScreen === 'clubs' && <ClubsListScreen onSelectClub={(id) => { setSelectedClubId(id); setCurrentScreen('club-details'); }} />}
        {currentScreen === 'club-details' && <ClubDetailsScreen clubId={selectedClubId} user={user} onBack={() => setCurrentScreen('clubs')} onSelectEvent={(id) => { setSelectedEventId(id); setCurrentScreen('event-details'); }} />}
        {currentScreen === 'event-details' && <EventDetailsScreen eventId={selectedEventId} user={user} onBack={() => setCurrentScreen('events')} />}
        {currentScreen === 'create-club' && <CreateClubScreen user={user} onCreated={(clubId) => { setSelectedClubId(clubId); setCurrentScreen('create-event'); }} />}
        {currentScreen === 'create-event' && <CreateEventScreen user={user} initialClubId={selectedClubId} onCreated={() => setCurrentScreen('events')} />}
        {currentScreen === 'my-registrations' && <MyRegistrationsScreen user={user} onSelectEvent={(id) => { setSelectedEventId(id); setCurrentScreen('event-details'); }} />}
        {currentScreen === 'profile' && <ProfileScreen user={user} onUserUpdate={(updated) => setUser(updated)} />}
      </main>
    </div>
  );
}

function LoginScreen({ onLogin }) {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ email, password })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      if (isRegister) {
        setSuccess('Registration successful! Please sign in.');
        setIsRegister(false);
      } else {
        onLogin(data.user);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const mockToken = 'mock_token_google_123_' + (email || 'user@example.com');
      const res = await fetch('/api/auth/google', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ idToken: mockToken })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google sign-in failed');
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '440px', margin: '3rem auto' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>🎓</div>
          <h2 style={{ margin: '0 0 0.5rem 0', fontSize: '1.75rem', fontWeight: 800 }}>{isRegister ? 'Create an Account' : 'Welcome Back'}</h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.95rem' }}>{isRegister ? 'Join Club Events to connect with your campus' : 'Sign in to access your clubs and events'}</p>
        </div>
        {error && <div className="alert-error">{error}</div>}
        {success && <div className="alert-success">{success}</div>}
        <form onSubmit={handleSubmit}>
          <label htmlFor="email">Email Address</label>
          <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="student@university.edu" />
          <label htmlFor="password">Password</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" />
          <button type="submit" disabled={loading} style={{ width: '100%', marginBottom: '1rem', marginTop: '0.5rem' }}>
            {loading ? 'Processing...' : (isRegister ? 'Create Account' : 'Sign In')}
          </button>
        </form>
        <button onClick={handleGoogleSignIn} disabled={loading} style={{ width: '100%', background: '#ea4335', marginBottom: '1.5rem' }}>
          Sign in with Google
        </button>
        <div style={{ textAlign: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '1.25rem' }}>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>
            {isRegister ? 'Already have an account?' : "Don't have an account?"}{' '}
            <button type="button" onClick={() => { setIsRegister(!isRegister); setError(''); setSuccess(''); }} style={{ background: 'none', color: 'var(--primary-color)', padding: 0, fontWeight: 600, minHeight: 'auto', minWidth: 'auto', boxShadow: 'none' }}>
              {isRegister ? 'Sign In' : 'Register Now'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

function EventsListScreen({ user, onSelectEvent }) {
  const [events, setEvents] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchEvents = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      const res = await fetch(`/api/events?${params.toString()}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load events');
      setEvents(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchEvents();
  };

  return (
    <div>
      <div className="hero-banner">
        <h2>Discover Campus Events</h2>
        <p>Explore student-led clubs, workshops, hackathons, and social events happening across campus. Join activities and connect with your university community.</p>
      </div>

      <div className="card" style={{ padding: '1.25rem 1.75rem', marginBottom: '2rem' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end', margin: 0 }}>
          <div style={{ flex: 1, minWidth: '260px', margin: 0 }}>
            <label htmlFor="search">Search events</label>
            <input id="search" type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by title, keyword, or topic..." style={{ margin: 0 }} />
          </div>
          <button type="submit" style={{ alignSelf: 'flex-end', minHeight: '44px' }}>Search Events</button>
        </form>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="loading">Loading exciting campus events...</div>
      ) : events.length === 0 ? (
        <div className="empty-state" style={{ padding: '4rem 2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🎉</div>
          <h3>No events found</h3>
          <p>We couldn't find any events matching your search criteria. Try a different keyword or check back later for new activities!</p>
        </div>
      ) : (
        <div className="grid">
          {events.map((ev) => (
            <div key={ev.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', position: 'relative' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', background: 'var(--primary-subtle)', color: 'var(--primary-color)', padding: '0.25rem 0.625rem', borderRadius: 'var(--radius-full)', fontWeight: 700, letterSpacing: '0.025em' }}>
                    {ev.club_title}
                  </span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                    {ev.registration_count >= ev.capacity ? 'Full' : `${ev.capacity - ev.registration_count} spots left`}
                  </span>
                </div>
                <h3 style={{ margin: '0 0 0.5rem 0', fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-main)' }}>{ev.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5', margin: '0 0 1rem 0' }}>{ev.summary || 'No summary provided.'}</p>
                {ev.tags && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--color-purple-600)', marginBottom: '1rem', fontStyle: 'italic' }}>
                    Tags: {ev.tags}
                  </div>
                )}
              </div>
              <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                  Registered: <strong style={{ color: 'var(--text-main)' }}>{ev.registration_count}</strong> / {ev.capacity}
                </div>
                <button onClick={() => onSelectEvent(ev.id)} aria-label={`View details for event ${ev.title}`}>View Details</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EventDetailsScreen({ eventId, user, onBack }) {
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editCapacity, setEditCapacity] = useState(30);
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchEvent = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/events/${eventId}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load event details');
      setEvent(data);
      setEditTitle(data.title);
      setEditSummary(data.summary || '');
      setEditTags(data.tags || '');
      setEditCapacity(data.capacity);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvent();
  }, [eventId]);

  const handleRegister = async () => {
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/events/${eventId}/register`, { method: 'POST', headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to register');
      setSuccess('Successfully registered for the event!');
      fetchEvent();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancel = async () => {
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/events/${eventId}/cancel`, { method: 'POST', headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to cancel registration');
      setSuccess('Successfully cancelled event registration.');
      fetchEvent();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdateEvent = async (e) => {
    e.preventDefault();
    setEditError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ title: editTitle, summary: editSummary, tags: editTags, capacity: Number(editCapacity) })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update event');
      setEvent(data);
      setSuccess('Event updated successfully!');
      setIsEditing(false);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = async () => {
    if (!window.confirm('Are you sure you want to delete this event?')) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete event');
      onBack();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="loading">Loading event details...</div>;
  if (error && !event) return <div><button onClick={onBack}>&larr; Back</button><div className="alert-error" style={{ marginTop: '1rem' }}>{error}</div></div>;
  if (!event) return <div className="empty-state">Event not found.</div>;

  const isOrganizer = user && user.id === event.owner_id;

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto' }}>
      <button onClick={onBack} style={{ marginBottom: '1rem', background: 'none', color: 'var(--primary-color)' }}>&larr; Back to Events</button>
      <div className="card">
        {error && <div className="alert-error">{error}</div>}
        {success && <div className="alert-success">{success}</div>}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span style={{ fontSize: '0.875rem', textTransform: 'uppercase', background: 'var(--primary-subtle)', color: 'var(--primary-color)', padding: '0.25rem 0.5rem', borderRadius: '0.25rem', fontWeight: 600 }}>
              {event.club_title}
            </span>
            {!isEditing && <h2 style={{ margin: '0.5rem 0 1rem 0' }}>{event.title}</h2>}
          </div>
          {isOrganizer && !isEditing && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => setIsEditing(true)}>Edit Event</button>
              <button onClick={handleDeleteEvent} style={{ background: '#dc2626', color: '#fff' }}>Delete Event</button>
            </div>
          )}
        </div>

        {isEditing ? (
          <form onSubmit={handleUpdateEvent} style={{ marginTop: '1rem' }}>
            {editError && <div className="alert-error">{editError}</div>}
            <label htmlFor="edit-event-title">Event Title</label>
            <input id="edit-event-title" type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            <label htmlFor="edit-event-summary">Summary</label>
            <textarea id="edit-event-summary" rows="3" value={editSummary} onChange={(e) => setEditSummary(e.target.value)} />
            <label htmlFor="edit-event-tags">Tags</label>
            <input id="edit-event-tags" type="text" value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="Comma-separated tags" />
            <label htmlFor="edit-event-capacity">Maximum Capacity</label>
            <input id="edit-event-capacity" type="number" min={event.registration_count} value={editCapacity} onChange={(e) => setEditCapacity(e.target.value)} required style={{ marginBottom: '1rem' }} />
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
              <button type="button" onClick={() => setIsEditing(false)} style={{ background: 'var(--text-muted)' }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <p style={{ marginBottom: '1.5rem', lineHeight: 1.6 }}>{event.summary || 'No summary provided.'}</p>
            <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '0.5rem', marginBottom: '1.5rem' }}>
              <p style={{ margin: '0.25rem 0' }}><strong>Organizer:</strong> {event.owner_email}</p>
              <p style={{ margin: '0.25rem 0' }}><strong>Capacity:</strong> {event.registration_count} / {event.capacity} registered</p>
              {event.tags && <p style={{ margin: '0.25rem 0' }}><strong>Tags:</strong> {event.tags}</p>}
            </div>

            {user ? (
              <div>
                {event.isRegistered ? (
                  <button onClick={handleCancel} style={{ background: '#ef4444' }}>Cancel Registration</button>
                ) : (
                  <button onClick={handleRegister} disabled={event.registration_count >= event.capacity}>
                    {event.registration_count >= event.capacity ? 'Event Full' : 'Register for Event'}
                  </button>
                )}
              </div>
            ) : (
              <p style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Please sign in to register for this event.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function CreateClubScreen({ user, onCreated }) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Academic');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch('/api/clubs', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ title, category, description })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create club');
      setSuccess('Club created successfully! Redirecting to create event...');
      setTimeout(() => {
        onCreated(data.id);
      }, 1000);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '2.5rem auto' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.5rem 0', fontSize: '1.75rem', fontWeight: 800 }}>Create a Student Club</h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.95rem' }}>Establish an official campus organization to host events and build community.</p>
        </div>
        {error && <div className="alert-error">{error}</div>}
        {success && <div className="alert-success">{success}</div>}
        <form onSubmit={handleSubmit}>
          <label htmlFor="club-title">Club Title</label>
          <input id="club-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Artificial Intelligence Society" />
          <label htmlFor="club-category">Category</label>
          <select id="club-category" value={category} onChange={(e) => setCategory(e.target.value)} style={{ height: '44px', marginBottom: '1.25rem' }}>
            <option value="Academic">Academic</option>
            <option value="Cultural">Cultural</option>
            <option value="Sports">Sports</option>
            <option value="Tech">Tech</option>
            <option value="Arts">Arts</option>
          </select>
          <label htmlFor="club-desc">Description</label>
          <textarea id="club-desc" rows="4" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is your club's mission and activities?" />
          <button type="submit" disabled={loading} style={{ width: '100%', marginTop: '1rem' }}>
            {loading ? 'Creating Club...' : 'Create Club'}
          </button>
        </form>
      </div>
    </div>
  );
}

function CreateEventScreen({ user, initialClubId, onCreated }) {
  const [clubs, setClubs] = useState([]);
  const [clubId, setClubId] = useState(initialClubId ? String(initialClubId) : '');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Academic');
  const [capacity, setCapacity] = useState(30);
  const [notes, setNotes] = useState('');
  const [useAi, setUseAi] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/clubs', { headers: getAuthHeaders() })
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setClubs(data);
          if (initialClubId && data.some(c => String(c.id) === String(initialClubId))) {
            setClubId(String(initialClubId));
          } else if (!clubId) {
            setClubId(data[0].id);
          }
        }
      })
      .catch(() => {});
  }, [initialClubId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ clubId, title, category, capacity: Number(capacity), notes, useAi, allowFallback: true })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create event');
      setSuccess('Event created successfully! Redirecting...');
      setTimeout(() => {
        onCreated();
      }, 1000);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <div style={{ maxWidth: '640px', margin: '2.5rem auto' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ margin: '0 0 0.5rem 0', fontSize: '1.75rem', fontWeight: 800 }}>Organize Campus Event</h2>
          <p style={{ color: 'var(--text-muted)', margin: 0, fontSize: '0.95rem' }}>Plan a workshop, hackathon, or meeting for your student club.</p>
        </div>
        {error && <div className="alert-error">{error}</div>}
        {success && <div className="alert-success">{success}</div>}
        {clubs.length === 0 ? (
          <div className="empty-state" style={{ padding: '3rem 1.5rem' }}>
            <h3>No Clubs Found</h3>
            <p>Please create a student club first before organizing an event.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label htmlFor="club-select">Select Club</label>
            <select id="club-select" value={clubId} onChange={(e) => setClubId(e.target.value)} style={{ height: '44px', marginBottom: '1.25rem' }}>
              {clubs.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
            <label htmlFor="event-title">Event Title</label>
            <input id="event-title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} required placeholder="e.g. Annual CodeSprint 2026" />
            <label htmlFor="event-cap">Maximum Capacity</label>
            <input id="event-cap" type="number" min="1" value={capacity} onChange={(e) => setCapacity(e.target.value)} required style={{ marginBottom: '1.25rem' }} />
            <label htmlFor="event-notes">Optional Notes / AI Prompts</label>
            <textarea id="event-notes" rows="3" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Add details or prompts for AI summary and tag generation..." />
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem', marginTop: '1rem', background: 'var(--bg-color)', padding: '0.75rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <input id="use-ai" type="checkbox" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} style={{ width: 'auto', margin: 0 }} />
              <label htmlFor="use-ai" style={{ margin: 0, fontWeight: 500, cursor: 'pointer' }}>Use AI to generate summary & tags automatically</label>
            </div>
            <button type="submit" disabled={loading} style={{ width: '100%' }}>
              {loading ? 'Creating Event...' : 'Create Event'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function MyRegistrationsScreen({ user, onSelectEvent }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/events?mine=true', { headers: getAuthHeaders() })
      .then(res => res.json())
      .then(data => {
        if (!Array.isArray(data)) throw new Error(data.error || 'Failed to load registrations');
        setEvents(data);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="hero-banner">
        <h2>My Registrations & Organized Events</h2>
        <p>Manage the campus events you have registered to attend or are organizing as a club leader.</p>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="loading">Loading your events...</div>
      ) : events.length === 0 ? (
        <div className="empty-state" style={{ padding: '4rem 2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📅</div>
          <h3>No events found</h3>
          <p>You have not registered for or organized any events yet. Browse campus events to get started!</p>
        </div>
      ) : (
        <div className="grid">
          {events.map((ev) => (
            <div key={ev.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', background: 'var(--primary-subtle)', color: 'var(--primary-color)', padding: '0.25rem 0.625rem', borderRadius: 'var(--radius-full)', fontWeight: 700, letterSpacing: '0.025em' }}>
                  {ev.club_title}
                </span>
                <h3 style={{ margin: '0.75rem 0 0.5rem 0', fontSize: '1.25rem', fontWeight: 700 }}>{ev.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5', margin: '0 0 1rem 0' }}>{ev.summary || 'No summary provided.'}</p>
              </div>
              <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                  Registered: <strong style={{ color: 'var(--text-main)' }}>{ev.registration_count}</strong> / {ev.capacity}
                </span>
                <button onClick={() => onSelectEvent(ev.id)} aria-label={`View details for event ${ev.title}`}>View Details</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileScreen({ user, onUserUpdate }) {
  return (
    <div style={{ maxWidth: '640px', margin: '2.5rem auto' }}>
      <div className="card" style={{ padding: '2.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '2rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1.5rem' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: 'var(--radius-full)', background: 'var(--primary-subtle)', color: 'var(--primary-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.75rem', fontWeight: 700 }}>
            {user?.email ? user.email.charAt(0).toUpperCase() : 'U'}
          </div>
          <div>
            <h2 style={{ margin: '0 0 0.25rem 0', fontSize: '1.5rem', fontWeight: 800 }}>User Profile</h2>
            <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem' }}>Student Account</p>
          </div>
        </div>
        <div style={{ background: 'var(--bg-color)', padding: '1.25rem 1.5rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginBottom: '1.5rem' }}>
          <p style={{ margin: '0.5rem 0' }}><strong>Email Address:</strong> {user?.email}</p>
          <p style={{ margin: '0.5rem 0' }}><strong>User ID:</strong> {user?.id}</p>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', margin: 0, fontStyle: 'italic' }}>
          Authentication providers: Local password & Google OAuth linked.
        </p>
      </div>
    </div>
  );
}

function ClubsListScreen({ onSelectClub }) {
  const [clubs, setClubs] = useState([]);
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchClubs = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (category) params.append('category', category);
      const res = await fetch(`/api/clubs?${params.toString()}`, { headers: getAuthHeaders() });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load clubs');
      setClubs(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClubs();
  }, [category]);

  return (
    <div>
      <div className="hero-banner">
        <h2>Student Clubs & Organizations</h2>
        <p>Explore official student clubs across academic, cultural, tech, sports, and arts categories. Find your community and get involved.</p>
      </div>

      <div className="card" style={{ padding: '1.25rem 1.75rem', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-end', margin: 0 }}>
          <div style={{ flex: 1, minWidth: '240px', margin: 0 }}>
            <label htmlFor="category-filter">Filter by Category</label>
            <select id="category-filter" value={category} onChange={(e) => setCategory(e.target.value)} style={{ height: '44px', margin: 0 }}>
              <option value="">All Categories</option>
              <option value="Academic">Academic</option>
              <option value="Cultural">Cultural</option>
              <option value="Sports">Sports</option>
              <option value="Tech">Tech</option>
              <option value="Arts">Arts</option>
            </select>
          </div>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {loading ? (
        <div className="loading">Loading student clubs...</div>
      ) : clubs.length === 0 ? (
        <div className="empty-state" style={{ padding: '4rem 2rem' }}>
          <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>🏛️</div>
          <h3>No clubs found</h3>
          <p>No student clubs match the selected category. Try selecting another category or check back soon.</p>
        </div>
      ) : (
        <div className="grid">
          {clubs.map((club) => (
            <div key={club.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', background: 'var(--primary-subtle)', color: 'var(--primary-color)', padding: '0.25rem 0.625rem', borderRadius: 'var(--radius-full)', fontWeight: 700, letterSpacing: '0.025em' }}>
                  {club.category}
                </span>
                <h3 style={{ margin: '0.75rem 0 0.5rem 0', fontSize: '1.25rem', fontWeight: 700 }}>{club.title}</h3>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5', margin: '0 0 1rem 0' }}>{club.description || 'No description provided.'}</p>
              </div>
              <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                  Organizer: <strong>{club.owner_email}</strong>
                </span>
                <button onClick={() => onSelectClub(club.id)} aria-label={`View details for club ${club.title}`}>View Details</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClubDetailsScreen({ clubId, user, onBack, onSelectEvent }) {
  const [club, setClub] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Academic');
  const [editDescription, setEditDescription] = useState('');
  const [editError, setEditError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError('');
      try {
        const clubRes = await fetch(`/api/clubs/${clubId}`, { headers: getAuthHeaders() });
        const clubData = await clubRes.json();
        if (!clubRes.ok) throw new Error(clubData.error || 'Failed to load club details');
        setClub(clubData);
        setEditTitle(clubData.title);
        setEditCategory(clubData.category);
        setEditDescription(clubData.description || '');

        const eventsRes = await fetch(`/api/events?clubId=${clubId}`, { headers: getAuthHeaders() });
        const eventsData = await eventsRes.json();
        if (Array.isArray(eventsData)) {
          setEvents(eventsData);
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    if (clubId) loadData();
  }, [clubId]);

  const handleUpdateClub = async (e) => {
    e.preventDefault();
    setEditError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await fetch(`/api/clubs/${clubId}`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ title: editTitle, category: editCategory, description: editDescription })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update club');
      setClub(data);
      setSuccess('Club updated successfully!');
      setIsEditing(false);
    } catch (err) {
      setEditError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClub = async () => {
    if (!window.confirm('Are you sure you want to delete this club?')) {
      return;
    }
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/clubs/${clubId}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete club');
      onBack();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <div className="loading">Loading club details...</div>;
  if (error) return <div className="alert-error">{error}</div>;
  if (!club) return <div className="empty-state">Club not found.</div>;

  const isOwner = user && user.id === club.owner_id;

  return (
    <div>
      <button onClick={onBack} style={{ marginBottom: '1.5rem', background: 'var(--surface-color)', color: 'var(--text-main)', border: '1px solid var(--border-color)', boxShadow: 'var(--shadow-sm)' }}>&larr; Back to Clubs</button>
      {success && <div className="alert-success">{success}</div>}
      {error && <div className="alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: '2.5rem', padding: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', background: 'var(--primary-subtle)', color: 'var(--primary-color)', padding: '0.25rem 0.625rem', borderRadius: 'var(--radius-full)', fontWeight: 700, letterSpacing: '0.025em' }}>
              {club.category}
            </span>
            <h2 style={{ margin: '0.75rem 0 0.5rem 0', fontSize: '2rem', fontWeight: 800 }}>{club.title}</h2>
          </div>
          {isOwner && !isEditing && (
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => setIsEditing(true)}>Edit Club</button>
              <button onClick={handleDeleteClub} style={{ background: '#dc2626', color: '#fff' }}>Delete Club</button>
            </div>
          )}
        </div>

        {isEditing ? (
          <form onSubmit={handleUpdateClub} style={{ marginTop: '1.5rem' }}>
            {editError && <div className="alert-error">{editError}</div>}
            <label htmlFor="edit-title">Club Title</label>
            <input id="edit-title" type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} required />
            <label htmlFor="edit-category">Category</label>
            <select id="edit-category" value={editCategory} onChange={(e) => setEditCategory(e.target.value)} style={{ height: '44px', marginBottom: '1.25rem' }}>
              <option value="Academic">Academic</option>
              <option value="Cultural">Cultural</option>
              <option value="Sports">Sports</option>
              <option value="Tech">Tech</option>
              <option value="Arts">Arts</option>
            </select>
            <label htmlFor="edit-desc">Description</label>
            <textarea id="edit-desc" rows="4" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} />
            <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
              <button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
              <button type="button" onClick={() => setIsEditing(false)} style={{ background: 'var(--text-muted)' }}>Cancel</button>
            </div>
          </form>
        ) : (
          <>
            <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem', lineHeight: '1.6', margin: '1rem 0 1.5rem 0' }}>{club.description || 'No description provided.'}</p>
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Club Organizer: <strong style={{ color: 'var(--text-main)' }}>{club.owner_email}</strong>
            </div>
          </>
        )}
      </div>

      <h3 style={{ fontSize: '1.5rem', fontWeight: 700, marginBottom: '1.25rem' }}>Associated Events ({events.length})</h3>
      {events.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
          <p style={{ margin: 0, fontSize: '1rem' }}>No events have been organized for this club yet.</p>
        </div>
      ) : (
        <div className="grid">
          {events.map((ev) => (
            <div key={ev.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.2rem', fontWeight: 700 }}>{ev.title}</h4>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', lineHeight: '1.5' }}>{ev.summary || 'No summary provided.'}</p>
              </div>
              <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>
                  Capacity: <strong style={{ color: 'var(--text-main)' }}>{ev.capacity}</strong>
                </span>
                <button onClick={() => onSelectEvent(ev.id)} aria-label={`View details for event ${ev.title}`}>View Details</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
