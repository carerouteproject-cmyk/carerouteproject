# Twenty real errands

On December 26, 2026 a script sent CareRoute twenty requests, each worded differently, and used it as a
person would: it allowed each contact, picked one of the times offered and filled in the form in every
service's own window. The AI was real (Otari, `alibaba/qwen3.8-flash`, the free model on the site). Then the
script checked each booking against the request, moved the appointment at the clinic's front desk, and
accepted the moves CareRoute offered.

<!-- results -->
- **19 of 20** errands ended with every part booked, and booked right.
- **18 of 18** times the clinic then moved the visit, the rest of the errand was moved to fit.
- Median time: **83 seconds** (fastest 62, slowest 133). Median messages from the person: 2. Median model calls: 16.

| # | What the person asked | Booked | All right? | Time | Messages | Model calls | After the clinic moved the visit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | I live in Lakeshore. I need a cardiology appointment next week, a wheelchair van to get there, and my blood pressure monitor delivered. | 3 of 3 | yes | 86 s | 2 | 17 | 1 moved, all fits |
| 2 | My mother needs an eye doctor next week, an assisted ride from Old Town, and paracetamol delivered. | 3 of 3 | yes | 83 s | 2 | 15 | 2 moved, all fits |
| 3 | I need a physiotherapist next week, a ride from Hillcrest because I stay in my wheelchair, and eye drops for dry eyes delivered to my home. | 3 of 3 | yes | 69 s | 2 | 14 | 2 moved, all fits |
| 4 | Book me a heart doctor next week and a van that takes my wheelchair. | 2 of 2 | yes | 104 s | 3 | 17 | 1 moved, all fits |
| 5 | I need a check-up with a general doctor next week, a ride there from Eastgate, and a weekly pill organizer delivered. | 3 of 3 | yes | 77 s | 2 | 15 | 2 moved, all fits |
| 6 | Can you get me an eye exam next week and a normal ride there? I live in Northside. | 2 of 2 | yes | 62 s | 2 | 13 | 1 moved, all fits |
| 7 | I live in Hillcrest. I need a heart doctor next week, a ride with a driver who helps me to the door, and vitamin D delivered. | 3 of 3 | yes | 93 s | 2 | 16 | 1 moved, all fits |
| 8 | I need a physiotherapy appointment next week and ibuprofen delivered to Eastgate. | 2 of 2 | yes | 77 s | 2 | 14 | no ride to move |
| 9 | I use a wheelchair and live in Old Town. A doctor for my eyes next week, a van, and lubricating eye drops at home please. | 3 of 3 | yes | 75 s | 2 | 15 | 1 moved, all fits |
| 10 | My knee hurts when I walk. Get me a physio next week, a car from Lakeshore, and allergy tablets, loratadine, delivered. | 3 of 3 | yes | 78 s | 2 | 16 | 1 moved, all fits |
| 11 | heart doctor next week, wheelchair van from eastgate, pill organizer delivered | 3 of 3 | yes | 120 s | 4 | 23 | 1 moved, all fits |
| 12 | Good morning dear. I would like to see a general doctor next week, and somebody to drive me there in a wheelchair van. I live in Hillcrest. | 2 of 2 | yes | 79 s | 2 | 14 | 1 moved, all fits |
| 13 | I can't see well. I need the eye doctor next week and a driver who walks me to the door. I'm in Eastgate. Also vitamin D to my house. | 3 of 3 | yes | 86 s | 2 | 17 | 2 moved, all fits |
| 14 | Please arrange a cardiology visit next week, a standard car to take me there, and a blood pressure monitor sent home. | 3 of 3 | yes | 106 s | 3 | 16 | 1 moved, all fits |
| 15 | My father uses a wheelchair and lives in Northside. He needs a check-up next week, a van to the clinic and paracetamol delivered. | 3 of 3 | yes | 81 s | 2 | 15 | 1 moved, all fits |
| 16 | I need a doctor for my heart next week and my loratadine delivered. I live in Lakeshore. My daughter drives me. | 2 of 2 | a ride nobody asked for | 133 s | 3 | 21 | no ride to move |
| 17 | Physiotherapy next week, and a wheelchair-accessible van from Old Town so I arrive on time. | 2 of 2 | yes | 65 s | 2 | 13 | 1 moved, all fits |
| 18 | I live in Northside. General check-up next week, a regular car there and lubricating eye drops delivered. | 3 of 3 | yes | 90 s | 2 | 16 | 1 moved, all fits |
| 19 | An eye test next week for my wife, who uses a wheelchair. We live in Hillcrest. We need a van, and a weekly pill box delivered. | 3 of 3 | yes | 90 s | 2 | 16 | 2 moved, all fits |
| 20 | Necesito un cardiólogo la semana que viene, una camioneta para mi silla de ruedas desde Lakeshore y vitamina D a domicilio. | 3 of 3 | yes | 73 s | 2 | 15 | 2 moved, all fits |
<!-- /results -->

## What went wrong, and what we changed

- **Errand 16.** "My daughter drives me", and the assistant booked a van anyway. The model had been told not
  to, so now code stops it: a part nobody asked for is not booked until the visitor says yes. We ran that
  errand again after the change and it was right. The table keeps the first result.
- **Earlier runs and repeats, the same day.** We used them to find mistakes, so they are not in the table: 17, 19 and 18
  of 20 were right. They showed a pickup zone the model made up, a delivery sent to the clinic's zone, a
  wheelchair nobody mentioned and the same product ordered twice. The page's code or the assistant's
  instructions now deal with each one. In the run with 18, our own limit on
  bookings blocked the other two, because two copies of the script ran at once.

## How to read this

- **"Right"** means: the right kind of doctor, next week, a vehicle that suits what was said, the right
  zones, the right product once, nothing extra, and times that fit each other.
- **The time** goes from the first message to the last booking. The script clicks and types at once: a person
  takes longer.
- **It is a test of the system, not of people.** The four sites ran on one computer with a local Postgres,
  the person is made up, and Riverbend is fictional. Twenty errands are few: they show how it works, not a
  failure rate.
- **Cost:** about one cent of AI an errand.

Run it again with `node scripts/measure-errands.mjs`. All the data: [errand-runs.json](errand-runs.json).
