'use strict';
/* All the game's content lives here: edit, add or correct questions without touching game.js.
   Law references are for England and Wales and follow the SIA door supervisor course content. */

/* Quick-fire questions: [question, [correct answer, wrong, wrong, wrong], explanation] */
const QUIZ = [
  ["What does SIA stand for?", ["Security Industry Authority", "Security Inspectors' Association", "Standing In Alleyways", "Serious Individuals in Anoraks"], "The Security Industry Authority regulates the private security industry in the UK."],
  ["Which Act of Parliament set up the SIA?", ["Private Security Industry Act 2001", "Licensing Act 2003", "Bouncers and Doormen Act 1987", "Police and Criminal Evidence Act 1984"], "The Private Security Industry Act 2001 created the SIA and the licensing scheme."],
  ["How long does a front line SIA licence last?", ["3 years", "1 year", "5 years", "Until your knees give out"], "Front line licences last three years, then you renew."],
  ["While you're working, where should your SIA licence be?", ["Worn where it can be seen", "In your wallet", "At home in the nice drawer", "Laminated on the fridge"], "Wearing your licence where it can be seen is a condition of holding it, unless the SIA has told you otherwise."],
  ["Which of these is NOT one of the four licensing objectives?", ["Maximising bar takings", "The prevention of crime and disorder", "Public safety", "The protection of children from harm"], "The four are: prevention of crime and disorder, public safety, prevention of public nuisance, and protection of children from harm."],
  ["What does Challenge 25 mean?", ["Anyone who looks under 25 is asked to prove they're 18 or over", "Nobody under 25 gets in", "You challenge 25 people a night", "The 25th person in the queue gets searched"], "It builds in a safety margin. The legal drinking age is still 18."],
  ["Which of these is acceptable proof of age?", ["A card with the PASS hologram", "A gym membership card", "A photo of a passport on a phone", "A note from their mum"], "Passport, photocard driving licence, or a proof of age card carrying the PASS hologram."],
  ["What legal power does a door supervisor have to search customers?", ["None. Searching is a condition of entry and needs consent", "The same as a police officer", "Full powers after midnight", "Only on people wearing big coats"], "You have no power to search. The venue makes it a condition of entry, and the customer must agree."],
  ["A customer refuses to be searched. What do you do?", ["Politely refuse them entry", "Search them anyway", "Search them when they're not looking", "Let them in, they seem nice"], "No consent means no search. No search means no entry, if searching is a condition of entry."],
  ["Section 3 of the Criminal Law Act 1967 lets you use:", ["Reasonable force to prevent crime or make a lawful arrest", "Any force you like if they started it", "Force only if you're over six foot", "Handcuffs on anyone rude"], "Such force as is reasonable in the circumstances, in the prevention of crime or in making or helping a lawful arrest."],
  ["Any force you use must be:", ["Reasonable, necessary and proportionate", "Fast, firm and filmed", "Loud, proud and allowed", "Whatever it takes"], "Those three words are what you'll be asked to justify afterwards."],
  ["What are the three sides of the fire triangle?", ["Heat, fuel and oxygen", "Smoke, flame and panic", "Heat, light and sound", "Matches, petrol and bad luck"], "Take away any one side and the fire goes out."],
  ["What colour is the label on a CO2 extinguisher, and what is it best for?", ["Black, for live electrical equipment", "Red, for paper and wood", "Yellow, for cooking oil", "Blue, for everything"], "CO2 has a black label. It leaves no residue and doesn't conduct electricity."],
  ["A deep fat fryer is on fire. Which extinguisher?", ["Wet chemical (yellow label)", "Water (red label)", "CO2 (black label)", "A pint of lager"], "Wet chemical is made for Class F fires: cooking oils and fats. Water makes burning oil explode outwards."],
  ["In counter-terrorism, what does HOT stand for?", ["Hidden, Obviously suspicious, Typical", "Hazardous, Odd, Ticking", "Hold, Observe, Tell", "Heavy, Old, Tatty"], "Is it Hidden? Obviously suspicious? Typical of what you'd expect to find there?"],
  ["What is the advice to the public in a firearms or weapons attack?", ["Run, Hide, Tell", "Stop, Drop, Roll", "Stand, Film, Post", "Fight, Flight, Freeze"], "Run if you can, hide if you can't, and tell the police on 999 when it's safe."],
  ["You've found a suspect package. How far away should you be before using a radio or phone?", ["At least 15 metres", "Arm's length", "1 metre", "It doesn't matter"], "Radios and phones should not be used within 15 metres of a suspect item."],
  ["What are the 4 Cs for dealing with a suspicious item?", ["Confirm, Clear, Communicate, Control", "Cover, Carry, Chuck, Cross fingers", "Call, Cordon, Coffee, Clock off", "Check, Cuddle, Collect, Close"], "Confirm it's suspicious, clear the area, communicate, and control access to the cordon."],
  ["A customer at the bar asks a member of staff for 'Angela'. What does it mean?", ["They feel unsafe and need discreet help", "They want the manager's autograph", "It's a cocktail order", "They've lost a friend called Angela"], "Ask for Angela is a scheme that lets someone who feels unsafe or threatened ask staff for help without a scene."],
  ["What is positional asphyxia?", ["When a person's position stops them breathing properly", "A type of fire extinguisher", "Fainting from standing too long", "Standing in the wrong place on the door"], "It's a risk in any restraint, above all face down or with weight on the back or chest. Watch their breathing the whole time."],
  ["You make a mistake in your notebook. What do you do?", ["Put one line through it and initial it", "Cover it with correction fluid", "Tear the page out", "Scribble until it's unreadable"], "Your notebook can end up as evidence. Mistakes stay readable, crossed through once and initialled."],
  ["How many protected characteristics does the Equality Act 2010 list?", ["9", "4", "12", "25"], "Age, disability, gender reassignment, marriage and civil partnership, pregnancy and maternity, race, religion or belief, sex, and sexual orientation."],
  ["Which of these is NOT a protected characteristic under the Equality Act 2010?", ["Which football team you support", "Religion or belief", "Disability", "Sexual orientation"], "You can't refuse entry because of a protected characteristic. Football shirts are a dress code matter."],
  ["Knowingly selling alcohol to someone who is drunk is:", ["An offence under the Licensing Act 2003", "Fine if they're paying", "Good customer service", "Only an issue on weekdays"], "It's an offence, which is one reason you turn drunk people away at the door."],
  ["During a search you find a small bag of white powder. What do you do?", ["Follow the venue's drugs policy: seize it, record it, secure it, hand it to the police", "Flush it down the toilet", "Give it back and tell them to behave", "Keep it in your pocket for later"], "Seized drugs are recorded, stored securely and handed to the police. Anything else puts you in possession."],
  ["There's been a serious assault in the venue. How do you treat the scene?", ["Preserve it: cordon it off, keep people out, touch nothing", "Mop up so the venue can reopen", "Collect the evidence into a carrier bag", "Let people take photos"], "Preserve the scene and the evidence until the police take over, and note who went in and out."],
  ["In dynamic risk assessment, what does POP stand for?", ["Person, Object, Place", "Push, Order, Pull", "Police, Officer, Please", "Punter, Outburst, Pavement"], "Assess the person, any object they have, and the place you're in."],
  ["What does SAFER stand for?", ["Step back, Assess threat, Find help, Evaluate options, Respond", "Shout, Act, Fight, Eject, Report", "Stop, Ask, Frisk, Eject, Relax", "Smile, Agree, Flee, Eat, Rest"], "A model for thinking before you act when a situation turns."],
  ["Which law gives 'any person' a power of arrest in England and Wales?", ["Section 24A of the Police and Criminal Evidence Act 1984", "Section 3 of the Criminal Law Act 1967", "The Licensing Act 2003", "The Highway Code"], "Section 24A PACE covers indictable offences, and only where it's necessary and a constable can't reasonably make the arrest instead."],
  ["You've arrested someone. What next?", ["Hand them to the police as soon as you can", "Hold them until closing time", "Interview them in the cellar", "Let them go if they apologise"], "Tell them they're under arrest and why, look after their welfare, and hand over to the police as soon as possible."],
  ["A customer is asked to leave by the licence holder's staff and refuses. They are now:", ["A trespasser", "A regular", "Under arrest", "The manager's problem only"], "Once permission to be there is withdrawn they are trespassing. Reasonable force to remove them is a last resort."],
  ["The Health and Safety at Work etc. Act dates from:", ["1974", "2001", "1967", "1999"], "It puts duties on employers and on you: look after your own safety and other people's."],
  ["A blue circular safety sign means:", ["You must do something (mandatory)", "Danger", "Fire exit", "Prohibited"], "Blue circle: mandatory. Red circle: prohibition. Yellow triangle: warning. Green rectangle: safe condition."],
  ["A yellow triangular safety sign means:", ["Warning of a hazard", "You must do something", "First aid", "No entry"], "Yellow triangle with a black border is a warning sign."],
  ["On the radio, what does 'Over' mean?", ["I've finished speaking and expect a reply", "The conversation is finished", "I'm over it", "Please repeat that"], "'Over' invites a reply. 'Out' ends the conversation. So 'over and out' contradicts itself."],
  ["What's the police non-emergency number?", ["101", "111", "911", "118 118"], "999 for emergencies, 101 for the police when it isn't one. 111 is the NHS."],
  ["You're ejecting a very drunk customer who is on their own. What should you also do?", ["Think about their welfare: friends, a taxi, somewhere safe", "Nothing, they're outside now", "Take their shoes so they can't come back", "Film it for the group chat"], "Your duty of care doesn't end at the rope. Vulnerable people left alone outside come to harm."],
  ["Someone thinks their drink has been spiked. What do you do first?", ["Get them somewhere safe, stay with them and get first aid or an ambulance", "Tell them to sleep it off", "Put them in a taxi alone", "Finish the drink to check"], "Look after the person first. Keep the drink for evidence and tell the manager and the police."],
  ["Working in a licensable role without an SIA licence is:", ["A criminal offence", "Fine for the first month", "Only a problem if you get caught twice", "Allowed on weeknights"], "You could face a fine, up to six months in prison, or both."],
  ["The venue has reached its capacity. What do you do on the door?", ["One in, one out", "Squeeze them in", "Let in anyone who tips", "Close your eyes and stop counting"], "Capacity limits come from the fire risk assessment and the premises licence."],
  ["A mate asks to see tonight's CCTV of someone falling over. Do you show them?", ["No. Only authorised people can view it, for a proper reason", "Yes, it's hilarious", "Yes, if they buy the drinks", "Only the good bit"], "CCTV footage is personal data, covered by the Data Protection Act 2018 and UK GDPR."],
  ["Which is the best way to stand when talking to an angry customer?", ["At a slight angle, out of arm's reach, hands open and visible", "Nose to nose", "Arms folded, blocking the door", "With your back to them"], "Space gives you time to react, and open hands signal that you're not a threat."],
  ["What does your body release in a 'fight or flight' reaction?", ["Adrenaline", "Insulin", "Caffeine", "Common sense"], "Adrenaline. Recognise it in yourself and in the customer: both of you think less clearly."],
  ["When must you tell the SIA about a change in your circumstances?", ["If you get a conviction or caution, or change your name or address", "Only at renewal", "Never, it's private", "Only if a customer complains"], "Keeping the SIA informed is a licence condition. So is reporting a lost or stolen licence."]
];

/* Spot the howler: each line is [text, null if fine, or the reason it's wrong] */
const HOWLERS = [
  { title: "Gary's incident report", intro: "Gary has written up last night's trouble. Tap every line that would make a trainer wince.", lines: [
    ["Incident report by Gary, door supervisor, front door team.", null],
    ["I wrote this three weeks after the incident, once I'd had time to make it sound better.", "Write it up at the time or as soon as you can afterwards, while it's fresh."],
    ["At 23:40 I saw a male in a red jacket throw a pint glass at the bar.", null],
    ["He was obviously a wrong 'un. You could tell by his face.", "Reports record facts: what you saw, heard and did. Opinions don't belong."],
    ["I spelled something wrong here, so I covered it in correction fluid.", "No erasures. One line through the mistake, then initial it."],
    ["I asked him to leave. He said, \"I'm not going anywhere, pal.\"", null],
    ["I left a few blank lines in case I think of something juicier later.", "No blank spaces. Gaps make it look like things were added afterwards."],
    ["I tore out the page with my drawing of the manager on it.", "Never tear pages out of a notebook that may become evidence."],
    ["Police attended at 23:55 and gave an incident number. Signed, dated and timed.", null]
  ]},
  { title: "Kev on the front door", intro: "Kev's been doing doors for twenty years and has opinions about the training. Tap what he gets wrong.", lines: [
    ["Kev keeps his SIA licence in his sock, where it's safe.", "Your licence is worn where it can be seen while you're working."],
    ["He greets customers and explains that searching is a condition of entry.", null],
    ["A customer refuses to be searched, so Kev searches him anyway. Rules are rules.", "No consent, no search. Without consent it's assault. Refuse entry instead."],
    ["A woman asks to be searched by a female colleague. Kev radios for one.", null],
    ["Kev finds a lock knife. \"Collect it on your way out, mate.\"", "An offensive weapon is seized and dealt with under the venue's policy, and the police are called."],
    ["A lad who looks about 19 shows a passport proving he's 22. Kev lets him in.", null],
    ["The next one shows a screenshot of his mate's driving licence. It's got a photo, so Kev accepts it.", "Only the original document counts, and it has to be theirs."],
    ["The venue reaches capacity. Kev switches to one in, one out.", null],
    ["Kev turns a group away because of the country they're from.", "Race, which includes nationality, is a protected characteristic under the Equality Act 2010. That's discrimination."]
  ]},
  { title: "Baz and the ejection", intro: "A customer is kicking off at the bar. Baz steps in. Tap the parts that should worry everybody.", lines: [
    ["Baz starts by talking calmly, with his palms open.", null],
    ["Then he goes nose to nose, to show who's boss.", "Keep your distance and stand at an angle. Crowding someone winds them up and leaves you no time to react."],
    ["The customer is asked to leave and refuses. Baz explains what happens next and gives him the chance to walk out.", null],
    ["Baz puts him in a headlock, because it worked in a film.", "Never hold someone around the neck. It can kill."],
    ["Two colleagues help escort him out, using the least force needed.", null],
    ["When he ends up on the floor, three staff lie across his back until he goes quiet.", "Weight on the back of someone face down risks positional asphyxia. 'Gone quiet' is a medical emergency."],
    ["Outside, the customer is drunk and alone, so Baz checks he has a safe way home.", null],
    ["Baz gives him a parting slap for all the paperwork.", "Force is only lawful while it's necessary. Once the threat is over, it's assault."],
    ["Baz writes up the incident and his use of force before going home.", null]
  ]},
  { title: "Trev and the fire alarm", intro: "It's 03:00 at the factory and the alarm is sounding. Trev is on duty. Tap his mistakes.", lines: [
    ["The alarm sounds. Trev assumes it's a drill and finishes his tea.", "Treat every alarm as real until you know otherwise."],
    ["He guides the night shift calmly to the nearest fire exit.", null],
    ["He sends one group down in the lift, because it's quicker.", "Never use lifts in a fire. They can fail or open onto the fire floor."],
    ["He finds a small waste-paper bin alight. He's trained and his exit is behind him, so he uses a water extinguisher.", null],
    ["A fuse board starts smoking. He uses the same water extinguisher on that.", "Water on live electrics can electrocute you. That needs CO2."],
    ["Someone wants to nip back in for their coat. Trev lets them. It's a nice coat.", "Nobody goes back in for anything until the fire service says it's safe."],
    ["At the assembly point, Trev tells the fire service what he saw and where.", null],
    ["Earlier that night he wedged a fire door open to get a breeze through.", "Fire doors hold back smoke and flame. Wedged open, they do nothing."]
  ]},
  { title: "Dot and the rucksack", intro: "Dot spots a bag by the entrance. Tap everything she should not have done.", lines: [
    ["Dot finds a rucksack tucked under a bench by the entrance. Nobody nearby claims it.", null],
    ["She runs through HOT: is it Hidden, Obviously suspicious, or Typical of what you'd find here?", null],
    ["She gives it a good shake to hear what's inside.", "Never touch or move a suspect item."],
    ["She radios control while standing right over it.", "No radios or phones within 15 metres of a suspect item."],
    ["She moves people away and keeps them away.", null],
    ["She puts a bucket over it, to be on the safe side.", "Don't cover it, move it or put it in water. Leave it alone and clear the area."],
    ["She works through the 4 Cs: Confirm, Clear, Communicate, Control.", null],
    ["She posts a photo of it online to warn everyone.", "That starts panic and tips people off. Report to control and the police, nobody else."]
  ]}
];

/* Night patrol: a 4 x 3 factory floor plan, rooms listed row by row. opts are [answer, points, feedback] */
const ROOMS = [
  { name: "Gatehouse", quiet: "Kettle, logbook, a biscuit tin with one custard cream left. Home." },
  { name: "Car park", quiet: "Empty, apart from a fox who looks like he works here.",
    event: { text: "A van sits in the far corner with its engine running and its lights off. No delivery is booked until 07:00.", opts: [
      ["Keep your distance, note the registration and description, and report it to control.", 150, "Observe and report. You're the eyes and ears, and you kept yourself safe."],
      ["Knock on the window and demand to see a delivery note.", -50, "Alone, at night, with an unknown vehicle. Lone working means not walking into the unknown."],
      ["Let the tyres down so it can't get away.", -50, "That's criminal damage, and now the offence on site is yours."] ] } },
  { name: "Loading bay", quiet: "Roller shutters down, padlocks on. A pigeon watches you from a girder.",
    event: { text: "A fire exit is wedged open with a pallet. There's a cold draught and one confused pigeon.", opts: [
      ["Check the area is clear, remove the pallet, secure the door, log it and tell control.", 150, "An insecure door could mean an intruder. Check, secure, record, report."],
      ["Leave it. Someone probably wants the fresh air.", -50, "An open fire exit is an open invitation, and a wedged fire door fails at its one job."],
      ["Padlock and chain the fire exit so it stays shut.", -50, "Never chain a fire exit. It has to open from the inside in an emergency."] ] } },
  { name: "Chemical store", quiet: "Every drum upright, every label facing out. Somebody here is very tidy.",
    event: { text: "A drum has leaked. A puddle is creeping across the floor past a corrosive warning label.", opts: [
      ["Keep clear, cordon the area off, report it to control and follow the site's spill procedure.", 150, "Unknown substance: stay away from it, keep others away, and call it in."],
      ["Mop it up with the blue roll from your pocket.", -50, "Unknown chemical, bare hands. The COSHH assessment would like a word."],
      ["Give it a sniff to work out what it is.", -50, "Your nose is not test equipment. Some of these fumes will drop you."] ] } },
  { name: "Offices", quiet: "Dark monitors and a motivational poster about teamwork. Nobody about.",
    event: { text: "A light is on. A man in a suit is going through a filing cabinet. He says he's the new regional manager and has forgotten his pass.", opts: [
      ["Stay polite, ask for ID, and verify him with control before he touches anything else.", 150, "Challenge politely and check. If he's real, he'll be glad you asked."],
      ["He's wearing a suit. Apologise and leave him to it.", -50, "A suit is not an access pass. Con artists rely on looking like they belong."],
      ["Rugby tackle him into the photocopier.", -50, "Reasonable, necessary and proportionate. He's holding a folder, not a crowbar."] ] } },
  { name: "Canteen", quiet: "The vending machine hums. It has been out of crisps since March.",
    event: { text: "The toaster is on fire. Properly on fire. It is still plugged in.", opts: [
      ["Raise the alarm. If it's small, you're trained and your exit is behind you, use the CO2 extinguisher.", 150, "Alarm first. CO2, with the black label, is safe on live electrical equipment."],
      ["Throw the washing-up bowl of water over it.", -50, "Water on live electrics. A shocking decision."],
      ["Carry the burning toaster outside at arm's length.", -50, "Now the fire is moving through the building, attached to you."] ] } },
  { name: "Warehouse", quiet: "Racking to the roof. Your footsteps echo. You do not look up.",
    event: { text: "A night-shift worker is lying at the foot of a ladder, not moving.", opts: [
      ["Check for danger, check for a response, call 999, give first aid, and don't move them unless they're in danger.", 150, "Danger, response, help. After a fall, assume a spinal injury and keep them still."],
      ["Drag them to the canteen, where it's warmer.", -50, "A fall can mean a spinal injury. Moving them could make it permanent."],
      ["Carry on. They're probably having a nap.", -50, "Nobody naps at the foot of a ladder. Check on them."] ] } },
  { name: "Boiler room", quiet: "Warm, loud and smells of dust. The gauges all point at the green bits.",
    event: { text: "There's a strong smell of gas. It's dark, and the light switch is right by your hand.", opts: [
      ["Touch nothing electrical, get out, raise the alarm from a safe place and call the gas emergency line.", 150, "A switch can spark. Get out and call 0800 111 999 from somewhere safe."],
      ["Flick the light on to find the leak.", -50, "One spark from that switch could light the lot."],
      ["Use your lighter to see better.", -100, "The good news: you found the leak. The bad news is everything else."] ] } },
  { name: "Server room", quiet: "Cold, with a thousand tiny green lights. None of them are your problem.",
    event: { text: "The air conditioning is dripping steadily onto a live power strip.", opts: [
      ["Keep clear of the water, cordon it off and report it to control for the on-call engineer.", 150, "Water and electricity is a hazard to report and keep people away from."],
      ["Unplug everything yourself, standing in the puddle.", -50, "Wet floor, live electrics, and you in the middle completing the circuit."],
      ["Mop around the power strip with a tea towel.", -50, "Damp cloth next to live sockets. Report it and stay out of it."] ] } },
  { name: "Production line", quiet: "Silent machines under dust sheets. They look like they're waiting for something.",
    event: { text: "A machine is running by itself with its safety guard removed. The shift ended hours ago.", opts: [
      ["Don't touch it. Keep people away and report it to control so the on-call engineer can make it safe.", 150, "You're not trained on it. Report the hazard and keep people clear."],
      ["Reach in and feel for the off switch.", -50, "Count your fingers. Now imagine fewer."],
      ["Jam it with a broom handle.", -50, "The machine now fires broom handles."] ] } },
  { name: "Packing", quiet: "Flat-packed boxes as far as the torch reaches. A radio someone left on plays quiet jazz.",
    event: { text: "On a bench: a wallet with £200 in notes and a staff ID card.", opts: [
      ["Record it, tell control, and book it into found property, with the cash counted and witnessed if you can.", 150, "Found property is recorded straight away, in detail, so nobody can doubt you later."],
      ["Put it in your pocket to hand in later, if you remember.", -50, "You meant well, but now it looks like theft. Record it at the time."],
      ["Take a tenner as a finder's fee.", -100, "That's theft. Your SIA licence is now a souvenir."] ] } },
  { name: "Yard", quiet: "Skips, pallets and a security light with a mind of its own.",
    event: { text: "Two figures are climbing the perimeter fence with bolt cutters and a large bag.", opts: [
      ["Stay back, keep watching from a safe spot, tell control and get the police called on 999.", 150, "A crime in progress is a 999 call. Be a good witness, not a casualty."],
      ["Sprint over on your own shouting \"Oi!\"", -50, "Two of them, one of you, and they've brought tools. Don't confront alone."],
      ["Throw your torch at them.", -50, "Now you're in the dark, and they have your torch."] ] } }
];

/* The door */
const FIRST = ["Dave", "Sharon", "Kev", "Tracey", "Baz", "Priya", "Gaz", "Chantelle", "Nigel", "Aisha", "Trev", "Mandy", "Olu", "Bex", "Daz", "Siobhan", "Raj", "Donna", "Wayne", "Mei", "Callum", "Fatima", "Stu", "Kerry"];
const LAST = ["Smith", "Patel", "O'Brien", "Jones", "Khan", "Pemberton", "Okafor", "Higgins", "Singh", "Trotter", "Nowak", "Braithwaite", "Chen", "Sidebottom", "Ali", "Ramsbottom", "Murphy", "Clegg", "Adeyemi", "Winterbottom", "Hughes", "Entwistle", "Begum", "Shufflebottom"];
const GOOD_ID = ["UK passport", "Photocard driving licence", "PASS hologram proof of age card"];
const BAD_ID = ["Gym membership card", "Library card", "Photo of a passport, on a phone", "Student card, no PASS hologram", "Supermarket loyalty card"];
const CALM = ["Calm and chatty", "Sober, slightly bored", "Polite, cold hands", "Cheerful, steady on their feet", "Quiet, checking their phone", "Sober and very keen to get in"];
const DRUNK = ["Swaying. Slurring. Holding the rope for balance", "Eyes glazed, has just hugged the barrier", "Can't find their own pocket. Smells like a brewery", "Singing. Has fallen off the kerb twice while queueing"];
const BAGS = ["Phone, keys, lip balm", "Wallet, phone, chewing gum", "Purse, portable charger, tissues", "Keys, phone, a slightly squashed sandwich", "Phone, bank card, emergency plasters", "Wallet, keys, a paperback"];
const CONTRABAND = [
  ["a lock knife", "A knife is an offensive weapon. Refuse entry, seize it under the venue's policy and call the police."],
  ["a small bag of white powder", "Suspected drugs. Refuse entry and follow the drugs policy: seize, record, secure, hand to the police."],
  ["a half-full bottle of vodka", "No bringing your own. Licensed premises can't allow outside alcohol in."],
  ["three fireworks", "Explosives in a packed venue. Absolutely not."],
  ["a can of pepper spray", "Pepper spray is a prohibited weapon in the UK. Refuse entry and call the police."]
];
const QUOTES = {
  clean: ["Evening. I should be on the list.", "Alright? Bit nippy out here.", "Hiya. Big queue tonight!", "Evening, boss. Busy one?", "Here's my ID. I know the drill."],
  list: ["I'm mates with the DJ. Well, his cousin.", "Do you know who I am?", "I'm definitely on there. Check again. Check the back.", "My name's not down? I've been coming here for years.", "I'm with them. Those people who just went in.", "I'm on the list at the place down the road, does that count?"],
  under: ["I'm 18, honest. I just look young for my age.", "My mum says I'm very mature.", "It's my birthday soon, so basically."],
  noid: ["I left my ID in my other jacket.", "Nobody ever asks me for ID. Ever.", "My ID's at home, but I can tell you my star sign."],
  badid: ["This is all I've got on me. It's got my name on!", "They accepted this at the last place.", "It's basically the same as a passport."],
  photo: ["I've had a haircut since then.", "It was a bad photo day.", "Everyone says I've changed."],
  name: ["That's my, er, professional name.", "I go by my middle name.", "It's a nickname. Everyone calls me that."],
  drunk: ["I've only had the one. The one bottle.", "I love you, mate. You're my best mate.", "I'm fine. FINE. Which one of you is the door?", "Shhhh. I'm not drunk. You're drunk."],
  item: ["That's not mine. I'm holding it for a friend.", "Oh, that? Forgot it was in there.", "Is that a problem?"],
  search: ["You're not looking in my bag. I know my rights.", "Nobody touches the bag.", "A search? What do you think I am?"],
  old: ["Haven't been asked for ID since 1989.", "ID? I've got a bus pass, will that do?", "I've got grandchildren older than you."],
  costume: ["Yes, I know. It's a hen do.", "Lost a bet. Don't ask.", "It's fancy dress. I was told it was fancy dress."]
};
/* What they say as they go in or get turned away. Ok = you called it right, Bad = you didn't. */
const PARTING = {
  inOk: ["Cheers, boss.", "Legend. Have a good one.", "Ta very much.", "Lovely. See you at kicking-out time."],
  inBad: ["Can't believe that worked.", "Too easy.", "Heh. Nice one, mate."],
  outOk: ["Fine. The place down the road has better chips anyway.", "Worth a try.", "I'll be back. Possibly with my mum.", "This is going in my review.", "Your loss. I'm a great dancer."],
  outBad: ["But I'm on the list! One star!", "Unbelievable. I want your badge number.", "My name was RIGHT THERE."]
};
const COSTUMES = ["Sober. Dressed as an inflatable dinosaur", "Sober. Full pirate outfit, plastic parrot included", "Sober. Wearing a wedding dress and trainers", "Sober. Dressed as a traffic cone"];

/* Radio check */
const PHONETIC = { A: "Alpha", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliet", K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu" };
const FAKE_PHONETIC = ["Banana", "Kevin", "Disco", "Sausage", "Kebab", "Lanyard", "Brian", "Gravy", "Torch", "Wotsit", "Queue", "Jumper", "Mango", "Yoghurt", "Zebra", "Xylophone"];
const MESSAGES = ["BD68 XKW", "FIRE DOOR", "GY21 ZJM", "LOST WALLET", "MV70 PYL", "BOX OFFICE", "QUIET NIGHT", "JAZZ CLUB", "HQ VAN 4", "WK15 UFC", "BACK GATE", "EXIT SIX"];
