/** Replies and reactions line up in order of fit, from the best idea to the comic miss. */
export type Exchange = {
  ask: string;
  replies: [string, string, string];
  reactions: [string, string, string];
};

export const DATES: { name: string; job: string; scenes: [Exchange, Exchange][] }[] = [
  {
    name: "Lumi", job: "Ghost photographer",
    scenes: [
      [
        {
          ask: "I'm invisible! Show my face in our photo?",
          replies: ["Face paint", "Sunglasses", "Clear gel"],
          reactions: ["I painted on a blush. Shall we dance?", "Two floating lenses! Now a dance?", "Even my dance moves are invisible!"],
        },
        {
          ask: "How will you see my feet in the dark?",
          replies: ["Glowing shoes", "White socks", "Bare feet"],
          reactions: ["Look! I can spell your name in light.", "Two little moons doing the waltz.", "I seem to have lost my left foot."],
        },
      ],
      [
        {
          ask: "A photo of us, please. No one watching?",
          replies: ["Photo booth", "Quiet garden", "Parade float"],
          reactions: ["Just us. Can I keep the prints?", "Only the bees saw. Can I keep one?", "The mayor wants a copy. Hide ours!"],
        },
        {
          ask: "Where can I keep our picture secret?",
          replies: ["Locket", "Back pocket", "Billboard"],
          reactions: ["Right where my heart used to be.", "Only my chair knows about us.", "Oh. We're on the evening news."],
        },
      ],
      [
        {
          ask: "A sleeping owl! A photo without a sound?",
          replies: ["Silent camera", "Draw us", "Say CHEESE!"],
          reactions: ["We got it! Oh, one eye just opened.", "You drew his yawn. He's waking up.", "He said CHEESE back. Both eyes open."],
        },
        {
          ask: "He's awake! Help me sing him to sleep?",
          replies: ["Hum with me", "Rock his nest", "Hoot battle"],
          reactions: ["I forgot to be shy. We're a duet!", "His little beak just started to snore.", "He won. I'm wide awake too."],
        },
      ],
    ],
  },
  {
    name: "Otto", job: "Octopus chef",
    scenes: [
      [
        {
          ask: "All eight sleeves in my soup! Help?",
          replies: ["Clip all eight", "Roll up two", "Longer cuffs"],
          reactions: ["Splendid! Eight dry arms for dancing.", "Two dry arms. Enough for a tango!", "Soup to my elbows. Fancy a dance?"],
        },
        {
          ask: "A dance that shows off all eight arms?",
          replies: ["Do the wave", "Slow waltz", "Hands in lap"],
          reactions: ["Arm eight just waved at arm one!", "Six arms are politely waiting.", "My lap has room for three."],
        },
      ],
      [
        {
          ask: "Picnic on a boat! Keep our lunch dry?",
          replies: ["Sealed tin", "Umbrella", "Colander"],
          reactions: ["Dry as a biscuit. Time for tea!", "That stops the rain. Tea, my dear?", "The sea ate our sandwiches. Tea?"],
        },
        {
          ask: "My boat rocks. Keep the tea in the cup?",
          replies: ["Snap-on lid", "Fill halfway", "Dinner plate"],
          reactions: ["A perfect sip in a perfect storm.", "Less tea. More room for biscuits.", "My bow tie takes two sugars."],
        },
      ],
      [
        {
          ask: "Share one noodle without cutting it?",
          replies: ["Take one end", "Loop it", "Knit a scarf"],
          reactions: ["Meet you in the middle! Sauce next.", "A pasta necklace! Just add sauce.", "It suits me. Now for the sauce."],
        },
        {
          ask: "Red sauce! Save my white dinner suit?",
          replies: ["Chef's apron", "Napkin", "Leaf blower"],
          reactions: ["I embroidered our initials on it.", "My bow tie sends its thanks.", "We're both dressed as tomatoes."],
        },
      ],
    ],
  },
  {
    name: "Ember", job: "Dragon singer",
    scenes: [
      [
        {
          ask: "My voice shoots flames. A sweet snack to toast?",
          replies: ["Marshmallows", "Cinnamon bun", "Ice cream"],
          reactions: ["Golden! Now comes the fiery encore.", "A warm-up act! Ready for more fire?", "Soup on a stick! One more high note!"],
        },
        {
          ask: "Encore! What stage can stand my flames?",
          replies: ["Stone stage", "Damp sand", "Paper stage"],
          reactions: ["Even the rocks gave me an echo!", "A little steam adds mystery.", "My stage left before I did."],
        },
      ],
      [
        {
          ask: "Sing a duet with me? I need a low voice.",
          replies: ["Sing bass", "Hum along", "Tiny squeak"],
          reactions: ["The floor shook! Let's try an echo.", "Mmm. A duet needs a grand echo.", "A mouse joined in! Or was it an echo?"],
        },
        {
          ask: "Where will our voices echo for miles?",
          replies: ["Deep canyon", "Empty hall", "Pillow fort"],
          reactions: ["Eight of us! What a glorious choir!", "Oh, I do like us in stereo.", "The pillows ate my grand finale."],
        },
      ],
      [
        {
          ask: "I've lost my voice. A silent show for two?",
          replies: ["Mime show", "Picture book", "Yodel class"],
          reactions: ["Bravo! I'll write you a love song.", "Found a rhyme. I'll write us a song.", "My yodel came out in writing."],
        },
        {
          ask: "I wrote us a song! Rhyme with 'flame'?",
          replies: ["Your name", "Rain", "Saucepan"],
          reactions: ["I get to sing your name twice!", "Close! I'll stretch the last note.", "Fine. You sing it. I'll play it."],
        },
      ],
    ],
  },
  {
    name: "Fern", job: "Cactus florist",
    scenes: [
      [
        {
          ask: "Picnic after our run! Seat for my spikes?",
          replies: ["Wooden bench", "Thick rug", "Air mattress"],
          reactions: ["Sturdy! Now for a victory bouquet.", "A bit prickly. You earned flowers!", "Pssssst. Want some victory flowers?"],
        },
        {
          ask: "You won! A big gold flower for a medal?",
          replies: ["Sunflower", "Buttercup", "Broccoli"],
          reactions: ["First place! And a snack for birds.", "Tiny gold medal for your thumb!", "We're entering the salad league."],
        },
      ],
      [
        {
          ask: "Race me! I need grip on the muddy trail.",
          replies: ["Spiked shoes", "Old sneakers", "Roller skates"],
          reactions: ["Great grip! Watch for puddles!", "Mud looks good on us. Puddle ahead!", "The wheels found a very deep puddle."],
        },
        {
          ask: "Big puddle! Keep my roses high and dry?",
          replies: ["Lift overhead", "Wrap in paper", "Teach to swim"],
          reactions: ["A bouquet and a shoulder workout!", "A few drops. Free watering!", "The roses prefer the backstroke."],
        },
      ],
      [
        {
          ask: "Play doubles? My spikes pop the ball.",
          replies: ["Solid rubber", "Tough leather", "Water balloon"],
          reactions: ["A bounce! Now let's mark the court.", "It held! We still need court lines.", "We're soaked. Let's draw a court."],
        },
        {
          ask: "Draw a straight line across my garden?",
          replies: ["Tight string", "Row of pots", "Loose snails"],
          reactions: ["Perfect! I'll race you to the net.", "A little zigzag keeps us quick.", "We've got six lines and a spiral."],
        },
      ],
    ],
  },
  {
    name: "Cosmo", job: "Rabbit astronaut",
    scenes: [
      [
        {
          ask: "My ears stick out of my spacesuit. Ideas?",
          replies: ["Tall helmet", "Fold them in", "Tiny hat"],
          reactions: ["All clear for takeoff! Hear that?", "Snug. I can still hear a signal.", "One ear fits! The other hears beeps."],
        },
        {
          ask: "A radio signal! How do we say hello?",
          replies: ["Send a beep", "Wave hello", "Shout in space"],
          reactions: ["Two beeps back! A double date?", "I think that star just winked.", "My helmet heard every word."],
        },
      ],
      [
        {
          ask: "Zero gravity. Keep our carrots on my tray?",
          replies: ["Strap them in", "Sticky dip", "Juggle them"],
          reactions: ["Buckled up! Time for carrot juice.", "That dip can hold juice boxes too!", "One's in orbit! Let's juice the rest."],
        },
        {
          ask: "How do we sip juice while floating?",
          replies: ["Juice pouch", "Catch drops", "Garden hose"],
          reactions: ["Two straws! You thought of us both.", "You got one! I got one in my ear.", "We have weather inside the ship."],
        },
      ],
      [
        {
          ask: "A moonwalk for two. Help me hop higher?",
          replies: ["Jet boots", "A leg up", "Lead slippers"],
          reactions: ["New record! Pick a landing spot!", "Nice boost! Where shall we land?", "A very short flight. Landing now."],
        },
        {
          ask: "Pick the softest landing for my tail!",
          replies: ["Pillow pile", "Patch of moss", "Gravel pit"],
          reactions: ["My tail wants to move in.", "Green looks good on a moon rabbit.", "My tail's full of moon rocks."],
        },
      ],
    ],
  },
];
