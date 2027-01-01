import json
R={}
for f in ('shots/rects_all.json','shots/rects_group.json'):
    try: R.update(json.load(open(f)))
    except FileNotFoundError: pass
S=[]  # sections: (label, narration, steps[(img, caption, sub, weight, tap)])
S.append(('GET STARTED', "Habit Journal is invite-only. Open the invite link from a friend and create your account. Then add it to your Home Screen, so it opens like any other app.", [
  ('join','Join with your invite','Open the link from a friend and create your account.',1,None),
  ('install','Add it to your Home Screen','It opens like an app, one tap away.',1,None)]))
S.append(('GOALS', "Start on the Goals page. A goal is where you want to be by the end of the year, like reading twenty books. You don't tick off the goal itself. You add a few small habits to it, and those are what move you forward. Tap Add a goal, then pick an example or write your own.", [
  ('goals','Goals: where you want to be by the end of the year','Each goal has a few small habits under it.',1.2,'goal_add'),
  ('goal_dialog','Add a goal in a minute','Pick a ready-made example or write your own, then add habits to it.',1,None)]))
S.append(('TODAY', "The Today page is where you'll spend most of your time. It lists everything you planned for today. Tap a habit to tick it off. Your first habit of the day gets a celebration. For habits you count, like glasses of water, tap plus. Busy day? Skip a habit, and your streak stays safe. Going away? Pause one habit, or all of them. You can also put your habits in the order that suits your day. Finish them all, and the whole screen celebrates with you.", [
  ('today_start','Today: your daily checklist','Everything you planned for today, in one place. Tap a habit to tick it off.',1.3,'tick_read'),
  ('celebrate_first','Your first habit of the day gets a celebration','',0.8,None),
  ('today_one','Count habits with plus and minus','Good for things like glasses of water.',0.8,'water_plus'),
  ('today_water','Count habits with plus and minus','Good for things like glasses of water.',0.5,'menu_btn'),
  ('habit_menu','Busy day? Skip it','A skipped day is not a missed day. Your streak stays safe.',1,'menu_pause'),
  ('pause_dialog','Going away? Pause','Pause one habit, or all of them, for a holiday or sick days.',1,None),
  ('reorder','Put your habits in your own order','Use the arrows, then save.',0.9,None),
  ('today_almost','Finish them all…','',0.6,'tick_run'),
  ('celebrate_all','…and the whole screen celebrates','',0.9,None)]))
S.append(('CALENDAR', "The Calendar shows how you're doing. Each row is a habit, and each square is a day. A filled square is a day you kept. Once a week, a five-minute review helps you see what worked, and pick one thing to change.", [
  ('calendar','Calendar: see your progress','Each row is a habit. Each square is a day. Filled means you kept it.',1.2,None),
  ('calendar2','Review your week in five minutes','See what worked and pick one thing to change.',1,None)]))
S.append(('GROUP', "The Group page is where friends keep each other going. Together you build a group streak. You see how much of their plan each person did, and how many habits they have, but never which habits. Send a cheer with one tap. Anyone can start a group challenge, one shared habit, like thirty days of reading, where everyone who joins sees each other tick in every day. Everything else stays private: your habits, goals and notes are only ever yours.", [
  ('group','Group: do it with friends','Keep a group streak going together.',0.9,None),
  ('group_members','See how everyone is doing','Percentages and a habit count. Never which habits.',1.1,'cheer_btn'),
  ('group_cheer_after','Send a cheer with one tap','',0.7,None),
  ('challenge_dialog','Start a group challenge','One shared habit, like 30 days of reading.',1,None),
  ('group_challenge','Tick in together, every day','Everyone who joins sees each other’s daily tick.',1,None),
  ('group_privacy','Private by default','Your group never sees your habits, goals or notes.',1,None)]))
S.append(('PROFILE', "On Profile, switch on a daily reminder. It only arrives if you still have habits open. And when you're ready, invite your own friends with your link or code.", [
  ('profile_reminder','A gentle daily reminder','It only arrives if you still have habits open.',1,None),
  ('profile_invite','Invite your friends','Share your invite link or code.',1,None)]))
INTRO="Welcome to Habit Journal. In under three minutes, you'll see how to turn one big goal into small daily habits, and how to keep going with friends."
OUTRO="That's Habit Journal. Finally finish the goal you keep putting off. Build habits that stick. And you won't be doing it alone. Ask a friend for an invite, or join the waiting list."
WPS=2.45   # words per second for a relaxed voice
def secs(text,pad=1.2): return round(len(text.split())/WPS+pad,1)
tl=[]; t=0.0
d=max(6.0,secs(INTRO)); tl.append(dict(kind='intro',t=t,dur=d,narration=INTRO)); t+=d
for si,(label,narr,steps) in enumerate(S):
    total=max(secs(narr), 4.2*sum(w for *_,w,_ in steps)*0+len(steps)*3.6); wsum=sum(st[3] for st in steps)
    for k,(img,cap,sub,w,tap) in enumerate(steps):
        d=round(total*w/wsum,2)
        tl.append(dict(kind='step',t=round(t,2),dur=d,section=si,label=label,img=img,cap=cap,sub=sub,tap=R.get(tap) if tap else None,narration=narr if k==0 else None)); t+=d
d=max(9.0,secs(OUTRO,2.5)); tl.append(dict(kind='outro',t=round(t,2),dur=d,narration=OUTRO)); t+=d
json.dump(dict(total=round(t,2),sections=[s[0] for s in S],items=tl),open('tl.json','w'),indent=1)
print('total',round(t,1),'s; words',sum(len(x['narration'].split()) for x in tl if x.get('narration')))
for x in tl: print(round(x['t'],1),x['dur'],x.get('img',x['kind']),'TAP' if x.get('tap') else '')
