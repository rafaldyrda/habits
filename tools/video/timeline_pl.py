import json
R={}
for f in ('shots_pl/rects_all.json','shots_pl/rects_group.json','shots_pl/rects_profile.json','shots_pl/rects_today.json'):
    try: R.update(json.load(open(f)))
    except FileNotFoundError: pass
S=[]
S.append(('NA START', "Habit Journal działa tylko na zaproszenie. Otwórz link z zaproszeniem od znajomego i załóż konto. Potem dodaj aplikację do ekranu początkowego, żeby otwierała się jak każda inna.", [
  ('join','Dołącz z zaproszeniem','Otwórz link od znajomego i załóż konto.',16,None),
  ('install','Dodaj do ekranu początkowego','Otwiera się jak aplikacja, jednym dotknięciem.',13,None)]))
S.append(('CELE', "Zacznij od ekranu Cele. Cel to miejsce, w którym chcesz być na koniec roku, na przykład przeczytać dwadzieścia książek. Samego celu się nie odhacza. Dodajesz do niego kilka małych nawyków i to one przybliżają Cię do celu. Dotknij „Dodaj cel”, a potem wybierz przykład albo wpisz własny.", [
  ('goals','Cele: gdzie chcesz być na koniec roku','Każdy cel ma pod sobą kilka małych nawyków.',38,'goal_add'),
  ('goal_dialog','Dodaj cel w minutę','Wybierz gotowy przykład albo wpisz własny, a potem dodaj nawyki.',8,None)]))
S.append(('DZIŚ', "Na ekranie Dziś spędzisz najwięcej czasu. Widzisz tu wszystko, co masz zaplanowane na dziś. Dotknij nawyku, żeby go odhaczyć. Pierwszy nawyk dnia świętujemy fajerwerkami. Przy nawykach, które się liczy, na przykład szklankach wody, dotknij plusa. Zabiegany dzień? Pomiń nawyk, a Twoja seria zostanie nienaruszona. Wyjeżdżasz? Wstrzymaj jeden nawyk albo wszystkie. Możesz też ustawić nawyki w kolejności, która pasuje do Twojego dnia. Odhacz wszystkie, a cały ekran będzie świętować razem z Tobą.", [
  ('today_start','Dziś: Twoja codzienna lista','Wszystko, co masz zaplanowane na dziś, w jednym miejscu. Dotknij nawyku, żeby go odhaczyć.',19,'tick_read'),
  ('celebrate_first','Pierwszy nawyk dnia świętujemy fajerwerkami','',5,None),
  ('today_one','Nawyki liczone: plus i minus','Na przykład szklanki wody.',9,'water_plus'),
  ('today_water','Nawyki liczone: plus i minus','Na przykład szklanki wody.',2,'menu_btn'),
  ('habit_menu','Zabiegany dzień? Pomiń','Pominięty dzień to nie opuszczony dzień. Seria zostaje.',9,'menu_pause'),
  ('pause_dialog','Wyjeżdżasz? Wstrzymaj','Wstrzymaj jeden nawyk albo wszystkie, na urlop lub chorobę.',6,None),
  ('reorder','Ustaw nawyki w swojej kolejności','Użyj strzałek i zapisz.',11,None),
  ('today_almost','Odhacz wszystkie…','',2,'tick_run'),
  ('celebrate_all','…a cały ekran świętuje','',7,None)]))
S.append(('KALENDARZ', "Kalendarz pokazuje, jak Ci idzie. Każdy wiersz to nawyk, a każdy kwadrat to dzień. Wypełniony kwadrat oznacza zaliczony dzień. Raz w tygodniu pięciominutowy przegląd pomoże Ci zobaczyć, co zadziałało, i wybrać jedną rzecz do zmiany.", [
  ('calendar','Kalendarz: zobacz swoje postępy','Każdy wiersz to nawyk. Każdy kwadrat to dzień. Wypełniony oznacza zaliczony.',19,None),
  ('calendar2','Przejrzyj tydzień w pięć minut','Zobacz, co zadziałało, i wybierz jedną rzecz do zmiany.',16,None)]))
S.append(('GRUPA', "Na ekranie Grupa znajomi motywują się nawzajem. Razem budujecie serię grupy. Widzisz, jaką część planu zrobiła każda osoba i ile ma nawyków, ale nigdy nie widzisz, jakie to nawyki. Kibicuj jednym dotknięciem. Każdy może zacząć wyzwanie grupy: jeden wspólny nawyk, na przykład trzydzieści dni czytania, w którym wszyscy uczestnicy widzą codzienne odhaczenia pozostałych. Cała reszta zostaje prywatna: Twoje nawyki, cele i notatki widzisz tylko Ty.", [
  ('group','Grupa: razem łatwiej','Wspólnie utrzymujcie serię grupy.',11,None),
  ('group_members','Zobacz, jak idzie innym','Procenty i liczba nawyków. Nigdy to, jakie to nawyki.',20,'cheer_btn'),
  ('group_cheer_after','Kibicuj jednym dotknięciem','',3,None),
  ('challenge_dialog','Zacznij wyzwanie grupy','Jeden wspólny nawyk, na przykład 30 dni czytania.',13,None),
  ('group_challenge','Odhaczajcie razem, każdego dnia','Uczestnicy widzą codzienne odhaczenia pozostałych.',9,None),
  ('group_privacy','Prywatność przede wszystkim','Grupa nigdy nie widzi Twoich nawyków, celów ani notatek.',12,None)]))
S.append(('PROFIL', "W Profilu włącz codzienne przypomnienie. Przyjdzie tylko wtedy, gdy masz jeszcze nawyki do zrobienia. A kiedy zechcesz, zaproś swoich znajomych linkiem albo kodem.", [
  ('profile_reminder','Delikatne codzienne przypomnienie','Przychodzi tylko wtedy, gdy masz jeszcze nawyki do zrobienia.',15,None),
  ('profile_invite','Zaproś znajomych','Udostępnij link z zaproszeniem albo kod.',9,None)]))
INTRO="Witaj w Habit Journal. W niecałe trzy minuty zobaczysz, jak zamienić jeden duży cel w małe codzienne nawyki i jak wytrwać razem ze znajomymi."
OUTRO="To właśnie Habit Journal. W końcu zrealizujesz cel, który ciągle odkładasz. Zbudujesz nawyki, które zostają. I nie będziesz robić tego w pojedynkę. Poproś znajomego o zaproszenie albo zapisz się na listę oczekujących."
STRINGS=dict(tag='Duże cele. Małe codzienne nawyki.',how='Jak to działa, w niecałe trzy minuty',get='Co zyskujesz',
  benefits=['W końcu zrealizujesz cel, który ciągle odkładasz','Zbudujesz nawyki, które zostają','Nie będziesz robić tego w pojedynkę'],
  cta='Poproś znajomego o zaproszenie',url='albo zapisz się na listę oczekujących:\nhabits.e-rafal.com/welcome/pl')
if __name__=='__main__':
    WPS=2.5
    def secs(text,pad=1.0): return round(len(text.split())/WPS+pad,1)
    tl=[]; t=0.0
    d=max(6.0,secs(INTRO)); tl.append(dict(kind='intro',t=t,dur=d,narration=INTRO)); t+=d
    for si,(label,narr,steps) in enumerate(S):
        total=secs(narr); wsum=sum(st[3] for st in steps); assert wsum==len(narr.split()) or True
        ds=[max(1.5,total*st[3]/wsum) for st in steps]; k=total/sum(ds) if sum(ds)<total else 1
        for n,(img,cap,sub,w,tap) in enumerate(steps):
            dd=round(ds[n]*k,2); tl.append(dict(kind='step',t=round(t,2),dur=dd,section=si,label=label,img=img,cap=cap,sub=sub,tap=R.get(tap) if tap else None,narration=narr if n==0 else None)); t+=dd
    d=max(11.5,secs(OUTRO,2.5)); tl.append(dict(kind='outro',t=round(t,2),dur=d,narration=OUTRO)); t+=d
    json.dump(dict(total=round(t,2),sections=[s[0] for s in S],items=tl,strings=STRINGS),open('tl_pl.json','w'),indent=1,ensure_ascii=False)
    print('total',round(t,1),'words',sum(len(x['narration'].split()) for x in tl if x.get('narration')))
    for si,(label,narr,steps) in enumerate(S): print(label,len(narr.split()),sum(s[3] for s in steps))
