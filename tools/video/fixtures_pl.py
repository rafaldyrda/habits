import datetime, json
NOW = datetime.datetime(2027, 1, 14, 10, 0, 0)
def ago(n): return (NOW.date() - datetime.timedelta(days=n)).isoformat()
ALL = [0,1,2,3,4,5,6]
def habit(id, title, n, **k):
    h = dict(id=id, user_id='me', goal_id=None, title=title, cue=None, days=ALL, archived_at=None, created_at=ago(60-n)+'T08:00:00Z', start_date=ago(45), kind='build', replacement=None, target_count=None, unit=None, times_per_week=None, sort_order=n)
    h.update(k); return h
def build(today_done=('h1',), water=5, celebrated=None):
    fx = {}
    fx['profiles'] = [dict(id='me', display_name='Kasia', share_progress=True, avatar_path=None), dict(id='u2', display_name='Magda', share_progress=True, avatar_path=None), dict(id='u3', display_name='Tomek', share_progress=True, avatar_path=None), dict(id='u4', display_name='Ola', share_progress=True, avatar_path=None)]
    fx['goals'] = [dict(id='g1', user_id='me', title='Przeczytać 20 książek', category='Mind', target_value=20, current_value=7, unit='książek', archived_at=None, created_at=ago(60)+'T08:00:00Z'),
                   dict(id='g2', user_id='me', title='Przebiec półmaraton', category='Health', target_value=21, current_value=8, unit='km', archived_at=None, created_at=ago(59)+'T08:00:00Z')]
    fx['habits'] = [habit('h1', 'Przeczytaj 10 stron', 1, cue='Przed snem', goal_id='g1'),
                    habit('h2', 'Posłuchaj audiobooka', 2, cue='Na spacerze', goal_id='g1'),
                    habit('h3', 'Biegaj 20 minut', 3, cue='Po porannej kawie', goal_id='g2'),
                    habit('h4', 'Pij wodę', 4, target_count=8, unit='szklanek'),
                    habit('h5', 'Siłownia', 5, times_per_week=3, goal_id='g2'),
                    habit('h6', 'Bez telefonu w łóżku', 6, kind='quit', replacement='Przeczytaj 5 stron', goal_id='g1')]
    ck = []
    miss = {'h1': {9}, 'h2': {3, 9, 17}, 'h3': {5, 9, 12, 20}, 'h4': {9, 15}, 'h6': {9, 22}}
    for h in ['h1','h2','h3','h4','h6']:
        for d in range(1, 40):
            if d not in miss[h]: ck.append(dict(habit_id=h, user_id='me', day=ago(d), status='done', amount=8 if h=='h4' else None))
    for d in (1, 3, 6, 8, 10, 13): ck.append(dict(habit_id='h5', user_id='me', day=ago(d), status='done', amount=None))
    for h in today_done: ck.append(dict(habit_id=h, user_id='me', day=ago(0), status='done', amount=None))
    if water: ck.append(dict(habit_id='h4', user_id='me', day=ago(0), status='done' if water >= 8 else 'partial', amount=water))
    fx['checkins'] = ck
    fx['notes'] = [dict(day=ago(1), body='Czytanie w pociągu zamiast przewijania.')]
    fx['reviews'] = []; fx['habit_pauses'] = []; fx['cheers'] = [dict(id='c1', group_id='gr', from_user='u2', to_user='me', day=ago(0), created_at=NOW.isoformat()+'Z')]
    fx['groups'] = [dict(id='gr', name='Klub 1%', owner_id='me', invite_code='demo1234abcd')]
    fx['group_members'] = [dict(group_id='gr', user_id=u) for u in ['me','u2','u3','u4']]
    fx['reminder_settings'] = [dict(user_id='me', enabled=True, remind_at='20:00:00', tz='UTC', lang='pl', last_sent_on=None, cheer_push=True)]
    fx['push_subscriptions'] = []
    m = lambda id, done, today, last7: dict(user_id=id, days_done=done, today_done=today, last7=last7)
    ch = dict(id='c1c1c1c1-0000-0000-0000-000000000001', group_id='gr', name='30 dni czytania', habit_title='Przeczytaj 10 stron', days=ALL, length_days=30, start_day=ago(11), end_day=ago(-18), created_by='u2', status='running', day_number=12, total_days=30, joinable=False,
              me=dict(habit_id='h1', has_left=False, closed=False), members=[m('u2', 12, True, list('ddddddd')), m('me', 11, 'h1' in today_done, list('dddmddd')), m('u3', 10, True, list('ddmdddd')), m('u4', 8, False, list('dmmddmt'))])
    p = lambda id, d, w, mo: dict(user_id=id, display_name='', day_pct=d, week_pct=w, month_pct=mo)
    rpc = dict(my_referrals=[dict(display_name='Magda', joined_at='2027-01-02T10:00:00Z'), dict(display_name='Tomek', joined_at='2027-01-03T10:00:00Z')], my_invite_code='DEMO123456',
               group_progress=[p('me', 40, 86, 91), p('u2', 100, 94, 96), p('u3', 67, 80, 84), p('u4', 0, 58, 72)],
               group_streaks=[dict(group_id='gr', current_streak=9, best_streak=14, kept_today=2, sharing_today=4)],
               group_habit_counts=[dict(user_id='me', habits_today=6), dict(user_id='u2', habits_today=4), dict(user_id='u3', habits_today=3), dict(user_id='u4', habits_today=5)],
               challenge_board=[ch], send_cheer='c9', set_habit_order=None)
    return fx, rpc
