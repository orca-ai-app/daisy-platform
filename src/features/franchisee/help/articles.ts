/**
 * Help article content for the franchisee portal.
 *
 * All copy is UK English, plain friendly tone, no em dashes (commas instead),
 * no emojis. Button/label text matches the actual UI exactly.
 */

// Relative on purpose: vite.config.ts imports this file at build time to emit
// help-index.json, and the config bundler does not apply the `@/` alias.
import { MEDICAL_HOST } from '../../../lib/publicUrls';

export interface HelpImage {
  /** Path under public/, e.g. '/help/emails/email-1-confirmation.png'. */
  src: string;
  alt: string;
  caption?: string;
}

export interface HelpSection {
  heading?: string;
  body?: string[];
  steps?: string[];
  images?: HelpImage[];
}

export interface HelpArticle {
  slug: string;
  title: string;
  summary: string;
  keywords: string[];
  sections: HelpSection[];
  related?: string[];
  videoUrl?: string;
  /**
   * True for the "What's coming" article: features agreed but not live yet.
   * Published in help-index.json so the triage form can say "already planned"
   * rather than "already in the guide" when someone asks for one of them.
   */
  upcoming?: boolean;
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: 'getting-started',
    title: 'Getting started',
    summary: 'How to log in, what each section of the portal is for, and where to go for help.',
    keywords: ['login', 'sign in', 'invite', 'navigation', 'overview', 'dashboard', 'portal'],
    sections: [
      {
        heading: 'Logging in',
        body: [
          'You log in at app.daisyfirstaid.com. Click "Sign in with Google" and use your daisyfirstaid.com email. There is no password to set or remember. If it will not let you in, contact HQ and they will check your details.',
          'Once you are in, you stay logged in unless you actively sign out.',
        ],
      },
      {
        heading: 'What each section is for',
        body: [
          'Dashboard: a summary of upcoming courses, recent bookings, and anything that needs your attention.',
          'Territories: the postcodes that make up your franchise area, shown on a map.',
          'Courses: your scheduled, completed, and cancelled course instances. This is where you add new classes and manage existing ones.',
          'Bookings: every booking made for your courses, with filters, search, and the ability to add offline bookings.',
          'Customers: people who have booked with you, plus anyone who has submitted a medical form for your classes.',
          'Clients: private clients (companies and groups) you run tailored courses for.',
          'Discounts: promotional codes you create for customers to use at checkout.',
          'Merchandise: the book sales you record, plus My shop, where you sell books and e-learning from your booking page. A running total for the month is shown.',
          'Payments: your Stripe connection. All card payments from customers are handled here.',
          'Profile: your personal details and your permanent medical form QR code.',
          'Help: these guides.',
        ],
      },
      {
        heading: 'Where to get help',
        body: [
          'Check the guides in this section first. If you cannot find the answer, use the triage form: https://simmance.ai/triage?client=daisy. Please do not email HQ or the developer directly. See Getting help.',
        ],
      },
    ],
    related: ['connecting-stripe', 'managing-courses', 'getting-help'],
  },

  {
    slug: 'connecting-stripe',
    title: 'Connecting your Stripe account',
    summary:
      'Why you need Stripe, how to connect it, and what happens to payments once it is set up.',
    keywords: [
      'stripe',
      'payments',
      'connect',
      'bank',
      'card',
      'payout',
      'online payments',
      'connect with stripe',
    ],
    sections: [
      {
        heading: 'Why you need to connect Stripe',
        body: [
          'Card payments from customers go directly into your own bank account via Stripe. Without a connected Stripe account, customers cannot pay online for your courses. You must complete this before the switchover from BookWhen.',
          "The platform takes a 2% fee. All other revenue settles directly to your bank on Stripe's normal payout schedule, which is usually within a few working days.",
        ],
      },
      {
        heading: 'How to connect',
        steps: [
          'Go to the Payments section in the left-hand navigation.',
          'Click "Connect with Stripe".',
          "You will be taken to Stripe's website. Sign in to your existing Stripe account, or follow the steps to create one if you do not have one yet.",
          'Once you authorise the connection, Stripe sends you back to the portal. The Payments page will show "Connected" with your masked account ID.',
        ],
      },
      {
        heading: 'What customers see',
        body: [
          'Customers pay by card on the booking page. They see a standard Stripe payment form. The charge appears on their statement under your Stripe account name.',
        ],
      },
      {
        heading: 'How payouts work',
        body: [
          'Stripe pays out to your linked bank account on its normal schedule, usually a few working days after each transaction. You can see full payout details in your Stripe dashboard, which you can open directly from the Payments page in the portal.',
        ],
      },
    ],
    related: ['getting-started', 'moving-from-bookwhen'],
  },

  {
    slug: 'managing-courses',
    title: 'Adding and managing your classes',
    summary: 'How to add a new course, edit it, cancel it, and manage ticket types and capacity.',
    keywords: [
      'course',
      'class',
      'schedule',
      'new course',
      'schedule a course',
      'ticket',
      'capacity',
      'spaces',
      'visibility',
      'public',
      'private',
      'hidden',
      'filter',
      'month',
      'cancel',
      'edit',
    ],
    sections: [
      {
        heading: 'Adding a new class',
        body: [
          'Go to Courses and click "Schedule a course". A wizard walks you through five steps.',
        ],
        steps: [
          'Template: pick the course type from the list provided by HQ.',
          'Venue and date: enter the event date, start and end times, venue name, address, and postcode. The system checks whether the postcode is within your territory and warns you if it is not.',
          'The venue name is the location line customers see on the class card, next to the date and the distance from them. If the venue name alone does not say where it is, put the town in it, for example "Horsham, Trafalgar Road Baptist Church". There is no separate location field. You can change the venue name on any existing class with "Edit course".',
          'Tip: the time boxes take typing, so click in and type 1430 for 14:30 rather than scrolling the pop-up list. The arrow keys nudge the time in steps too.',
          'Pricing and capacity: set the price and maximum number of spaces. You can also add ticket types here (for example, Individual, Couple, or Family).',
          'Visibility: choose Public (appears on the Daisy website) or Private (direct link only, for clients and private groups). Private courses require a description.',
          'Review: check all the details, then save. You are taken straight to the course page.',
        ],
      },
      {
        heading: 'Editing a course',
        body: [
          'Open the course from the Courses list and click "Edit course" at the top right. You can change the date, time, venue and capacity. You cannot edit a cancelled course.',
          'To make a class private, open it and click "Unpublish" at the top of the class page. It disappears from the class finder on the website but stays on your Courses list (marked Hidden), and its booking link still works, so you can send it to the people it\'s for. Click "Publish" to put it back.',
          'The class description is what customers read on the booking page, so it is the place for venue detail: how to find the room, parking, baby change, what to bring. Leave it blank and the standard course description shows instead.',
          'When you change the date, time or address of a class people have booked, saving asks whether to tell them. Choose "Save and email" to send each booked customer the new details, or "Save without emailing" when the change does not affect them. Changing only the name or description never emails anyone.',
          'Either way, the reminders and follow-up emails people have not had yet move with the class, so they arrive at the right time for the new date and time. Anything already sent stays sent. If the new time is very soon, a reminder that is now overdue goes straight away, and one for a class that has already started is dropped.',
          "One thing you cannot change is the course type. The type is the class's identity, bookings and certificates hang off it, so if a class was created on the wrong course, schedule a new class on the right one, open each booking and use Transfer to move it across, then cancel the old empty class. A transfer moves a booking exactly as it is, price and ticket included. Its reminders move with it, so the customer is reminded about the new class, not the old one, whether or not you tick the box to email them.",
        ],
      },
      {
        heading: 'Cancelling a course',
        body: [
          'Open the course and click "Cancel course". You will be asked for a reason. Existing bookings are kept in the system and their customers can still be seen in Bookings. Refunds, where owed, need to be processed in your Stripe dashboard.',
        ],
      },
      {
        heading: 'Ticket types',
        body: [
          'A ticket type is a named category with a price and a number of seats it consumes. For example, a Couple ticket might consume 2 spaces while a Single ticket consumes 1.',
          'On a course page, scroll to the ticket types section. Click "Add ticket type" to create one. You can also edit or delete existing ticket types using the pencil and bin icons on each row.',
          'Use "Max available" to cap how many of a ticket type can sell, for example 1 of a discounted Group ticket. Leave it blank for no limit. You can set it when creating the class or from the course page afterwards.',
          '"Spaces" means the number of places left on the course based on capacity minus the seats consumed by confirmed bookings. When spaces reach zero, the course shows as full.',
          "Customers can choose a mix of ticket types in one checkout, for example a Couple and a Single, so you don't need combined tickets for the usual mixes.",
          'You can add a ticket type to a class at any time, including after it is published and after people have booked: open the class (not Edit) and use "Add ticket type" in the Ticket types section. It shows on your booking page straight away.',
          "Editing a ticket type's name or price also changes it on bookings already made with that ticket. To sell something different on a class people have already booked, add a new ticket type rather than editing the existing one. If bookings ever show the wrong ticket, send a triage form with the class date and we'll put them right.",
        ],
      },
      {
        heading: 'Finding your way around a busy list',
        body: [
          'The Courses list opens on your upcoming classes only, so past classes are out of the way by default. To see earlier classes, use the date dropdown along the top: Past only, a named month, or All dates. Choosing Past only, Last month or an earlier month also switches Status to All, so your completed classes show. The Status dropdown hides cancelled classes in the same way. Classes move to Completed automatically overnight once their date has passed, so Status set to Scheduled shows only classes still to run. The other filters are course type and a venue box. Your choices are remembered on that device, so set them once and the list stays how you like it.',
          'The date dropdown includes the next six months by name, so you can jump straight to, say, November. The venue box filters by venue name or postcode as you type, useful when you run classes across several locations.',
          'To see only your live online classes, type "online" in the venue box. Every online class has "Live online" as its venue, so this shows just those.',
          'The Public/Private dropdown beside Status narrows the list by who can find the class. Public shows only classes listed in the course finder on the website. Private shows the rest: classes you have hidden from the finder and private client classes. All classes shows both.',
          'The list puts a month heading, such as "October 2026", above each month\'s classes, whichever way round you sort it with the "Latest first" or "Soonest first" button. When a month carries on to the next page, that page starts with the same heading so you always know where you are. The Calendar view is unchanged.',
        ],
      },
      {
        heading: "When a class's date has passed",
        body: [
          'Overnight after a class runs, it moves to Completed and its booking link closes, so nobody can book a class that has already happened.',
          'If a class needs to stay open for longer, for example because the date was only a booking deadline, open it, click "Edit course" and move the date forward. It reopens for bookings as soon as you save. Choose "Save without emailing" if the people already booked do not need to hear about it.',
          "A class's date also sets its reminders and follow-up emails, which go to everyone booked on it. So create each session as its own class, rather than using one class as a sign-up list for sessions on other dates.",
        ],
      },
      {
        heading: 'Who came to a past class',
        steps: [
          'Open Courses and set the date dropdown at the top to "Past only", or choose the month.',
          'Open the class.',
          '"Who\'s booked" lists everyone who booked a place. The Medical declarations card lists everyone who filled in the medical form on the day, which is the best record of who actually attended, for example when sending certificates.',
          'Attendees who gave an email on the medical form show it under their name. Click "Copy emails" to copy them all at once, then paste them into the BCC line of your email. Forms filled in before October 2026 show an email only if the attendee ticked "Email me about my certificate"; copy those with "Copy certificate emails".',
        ],
      },
    ],
    related: ['booking-links', 'bookings'],
  },

  {
    slug: 'booking-links',
    title: 'Sharing your booking link',
    summary:
      'Every class has its own booking link. Here is how to find it, share it, and what customers see.',
    keywords: [
      'booking link',
      'share',
      'whatsapp',
      'copy link',
      'public',
      'website',
      'postcode search',
      'book online',
      'filter',
      'filtered link',
      'course type',
      'month',
      'level 3',
      'colour',
      'colours',
      'enquiry',
    ],
    sections: [
      {
        heading: 'Finding the booking link for a class',
        body: [
          'Open the class from the Courses list. On the course detail page, find the Booking link card. It shows the full URL for that class.',
          'Click "Copy link" to copy it to your clipboard, or click "Send via WhatsApp" to open WhatsApp with the link pre-filled in a message.',
        ],
      },
      {
        heading: 'What customers see when they follow the link',
        body: [
          'The link opens the Daisy booking page for that specific class. Customers see the course name, date, time, and venue, and can choose a ticket type. They fill in their details and pay by card through Stripe.',
          'After paying, the emails take care of themselves: the customer gets a confirmation, a reminder the day before and another two hours before, and you get a new-booking alert. The wording is the same for every franchisee, but you can add your own joining details to each class, and they go on all three customer emails. "Emails your customers get" shows each one.',
        ],
      },
      {
        heading: 'Public classes and the website',
        body: [
          'If you set a class to Public when creating it, it appears automatically on the Daisy website. Visitors can search by postcode and find it. You do not need to do anything extra.',
          "When a customer searches a postcode or town, they see every public class within 15 miles, plus all the public classes of the trainer who covers that area, however far away. This protects each trainer's area, so your classes do not show in a neighbour's search when your venues are more than 15 miles from it.",
          'To reach customers further away, share your own booking page or a filtered link instead. It lists all your classes, wherever the customer lives.',
          'Private classes do not appear in the postcode search. Share the booking link directly with the group or client.',
          'A private class at a venue (a baby hub, a nursery, a workplace) shows the venue on its booking page and does not ask the booker for an address. Fill in the venue name, address and postcode when you create the class.',
          'If you tick "Venue to be confirmed" on a private class, the booking page says "At your home" and offers an optional address box, so a group can share one link even if some of them do not know where the class is. Whatever a booker enters shows on their booking under Class address. Once you know the venue, edit the class and fill it in, and the booking page shows it instead.',
        ],
      },
      {
        heading: 'Sending a customer a filtered link',
        body: [
          'When someone enquires about one kind of course, you can send a single link that shows only your classes of that type, rather than your whole schedule. The easy way: on the Courses page click "Link for customers", choose the course type and, if you like, a month, then use Copy link or Send via WhatsApp. If you would rather build the link yourself, it is:',
          'https://booking.daisyfirstaid.com/search?franchisee=YOUR-NUMBER&course-type=TYPE',
          'To find YOUR-NUMBER, go to Profile in the left-hand menu and look at the Account summary box on the right: the first row, "Franchisee number", is it (the same number as your instructor number for the medical form). Replace TYPE with one of: baby-family, paediatric, workplace, teaching-children, online, or bespoke-other. For example, a Level 3 enquiry gets course-type=paediatric.',
          'You can narrow to one month too by adding &month=2026-10 (year and month). Customers can always widen or clear the filters themselves on the page, so a link never traps anyone.',
        ],
      },
      {
        heading: 'Filters and colours on the booking page',
        body: [
          'Customers browsing your classes can now filter by course type and month using the dropdowns above the list, and every class card carries a colour for its course family so the list is scannable at a glance.',
          'The colours are: pink for baby and family classes, blue for paediatric courses (including Anaphylaxis), coral for workplace courses (including Duty of Care and Basic Life Saver), green for teaching children, yellow for live online, and violet for bespoke and anything else.',
        ],
      },
    ],
    related: ['managing-courses', 'bookings'],
  },

  {
    slug: 'bookings',
    title: 'Managing bookings',
    summary:
      'How to view and filter bookings, add an offline booking, mark it as paid, add notes, and cancel.',
    keywords: [
      "who's coming",
      'attendee',
      'attendees',
      'attendee details',
      'each person',
      'every person',
      'names and emails',
      'email addresses',
      'individual email',
      'candidates',
      'learners',
      'learner details',
      'learner',
      "learner's",
      "learner's details",
      'individuals',
      'individual',
      'email address',
      'booking form',
      'multiple places',
      'more than one place',
      'several people',
      'group booking',
      'nursery',
      'level 3',
      'how did you hear',
      'heard about us',
      'referral',
      'word of mouth',
      'advertising',
      'tracking',
      'on behalf',
      'booking for someone else',
      'someone else',
      'staff',
      'council',
      'name does not match',
      'booking',
      'add booking',
      'mark as paid',
      'add note',
      'cancel booking',
      'cheque',
      'invoice',
      'offline',
      'phone',
      'pending',
      'order',
      'basket',
      'several tickets',
      'more than one ticket',
    ],
    sections: [
      {
        heading: 'The bookings list',
        body: [
          'Go to Bookings. The list shows all bookings for your courses with the customer name, course, ticket type, total, payment status, and booking status.',
          'Use the search box to find a specific booking by reference. Use the drop-down filters to narrow by payment status, booking status, or date range.',
          'Click any row to open the full booking detail.',
        ],
      },
      {
        heading: "Didn't finish paying",
        body: [
          'If a customer starts booking online but doesn\'t finish paying, their place is held for about half an hour and then released so someone else can book it. On your dashboard they show as "didn\'t finish paying". On the class page, Who\'s booked lists the people still booked first, and anyone who didn\'t finish paying or cancelled sits underneath under "No longer booked", so the top of the list is your register. In the Bookings list the payment shows as "didn\'t finish" and the booking as cancelled. The customer didn\'t cancel, and nothing was charged.',
          "About an hour later they're sent one email saying their place is still available, with a button that takes them back to the booking with their details already filled in. You don't need to chase them. If they come back and pay, the booking appears as normal.",
        ],
      },
      {
        heading: 'Orders with more than one ticket',
        body: [
          'On your booking page a customer can choose several ticket types for a class in one go, for example 1 Double and 1 Single, and add items from your shop to the same order. They pay once, in one Stripe payment.',
          'Each ticket type in the order is its own row in Bookings. The first row has the reference the customer was given, for example DA-2026-00075-901, and the others add -2, -3 and so on (DA-2026-00075-901-2). Search for the reference and you see every row of the order.',
          'Shop items bought in the order appear under Merchandise as online sales, against that class.',
          'The customer gets one confirmation listing everything they bought, and you get one "New booking" email listing it all too. Reminders and follow-ups go once for the whole order, not once per ticket.',
          'You can cancel one row on its own; the customer keeps getting reminders while any row of the order still stands. If you move one row to another class, it leaves the order and becomes a booking of its own on the new class, and the rest of the order stays where it was. The customer gets the day-before and two-hours-before reminders for the new class, whether or not you tick the box to email them, and keeps the reminders for the old class while any row of the order is still on it. An order still waiting for payment cannot be moved until it is paid.',
          "The booker's details are the ones on the booking. If they are booking for someone else, or for several people, they can list who's coming in the \"Who's coming?\" box (see What customers can tell you when they book). Each attendee also gives their own name and email on the medical form at the class, and they show on the class page under Medical declarations, ready for certificates and anything from that class.",
        ],
      },
      {
        heading: 'What customers can tell you when they book',
        body: [
          "Every class booking form has two optional questions near the customer's details. Neither is ever required, so some bookings will still come in without them.",
          "\"Who's coming?\": for anyone booking on someone else's behalf, or booking several people, for example a nursery or council office booking staff onto a Level 3 course. They can put the name and email address of everyone they are booking for. The booker's own name stays on the booking, because they are the one paying, so their name doesn't need to match the person attending.",
          '"How did you hear about us?": Facebook, Instagram, Google search, the Daisy First Aid website, a recommendation, a nursery, school or workplace, having been to a Daisy class before, or something else.',
          "You'll see both on the booking, in your \"New booking\" email and in the bookings CSV download. Who's coming also shows under the booker's name in Who's booked on the class page. For an order with several ticket rows, they are on the first row.",
          "Bookings you add yourself with Add booking don't have these answers. Use the booking's notes for anything like that.",
        ],
      },
      {
        heading: 'Adding an offline booking',
        body: [
          'Use "Add booking" when someone books by phone, pays by cheque, or you need to invoice them. The booking is created with a payment status of "pending" so you can mark it paid once money arrives.',
          'The class list opens on your upcoming classes. To add someone to a class that has already happened, in the last 90 days, click "Already run (last 90 days)" above the list first.',
        ],
        steps: [
          'Click "Add booking" at the top right of the Bookings page.',
          'Choose the class from the list. It includes classes that ran in the last 90 days, so you can still record someone who paid on the day.',
          'Choose the ticket type.',
          'Enter the quantity.',
          "Fill in the customer's name, email, and phone number.",
          'Save. The booking is created and you are taken to its detail page.',
        ],
      },
      {
        heading: 'Taking a cheque or invoice payment',
        body: [
          'It is two steps. First "Add booking" creates the booking as confirmed but awaiting payment, so the place is held and the space count is right. Then, once the money arrives (bank transfer, cheque, cash), open the booking and click "Mark as paid", enter a payment reference such as the transfer or invoice number, and confirm. An offline booking never times out, so there is no rush between the two steps.',
          'The same "Mark as paid" button appears on any booking still showing payment status "pending", including a website booking whose card payment did not complete but where the customer has since paid you another way.',
        ],
      },
      {
        heading: 'Adding a note',
        body: [
          'Open the booking and click "Add note". Notes are append-only, each timestamped with the date and time it was added. They are useful for recording things like special requirements or follow-up actions.',
        ],
      },
      {
        heading: 'Cancelling a booking',
        body: [
          'Open the booking and click "Cancel booking". You will be asked for a cancellation reason. Optionally enter a refund amount as a record-only flag. The actual refund, where owed, needs to be processed in your Stripe dashboard.',
        ],
      },
      {
        heading: 'Carrying over BookWhen attendees',
        body: [
          'If you have existing attendees from BookWhen, add them as offline bookings and mark them as paid. This keeps your spaces count accurate on the new system. See the guide "Moving from BookWhen" for the full process.',
        ],
      },
    ],
    related: ['managing-courses', 'moving-from-bookwhen'],
  },

  {
    slug: 'automatic-emails',
    title: 'Emails your customers get',
    summary:
      'Every email the system sends about a booking: when it goes, who gets it, what it says, and where each detail comes from.',
    keywords: [
      'email',
      'emails',
      'reminder',
      'day before',
      'confirmation',
      'follow up',
      'follow-up',
      'refresher',
      'joining details',
      'zoom',
      'parking',
      'sign in',
      'reception',
      'what customers receive',
    ],
    sections: [
      {
        heading: 'They send themselves',
        body: [
          'You do not switch anything on. Every online booking sets off the emails below, and each one arrives within about five minutes of being due.',
          'They go to the person who made the booking, at the email address they gave at checkout. If one person books for a group, only they get the emails, so ask them to pass the details on. Anyone who books their own place gets their own.',
          'The wording is the same for every franchisee and is written by HQ. What you control is the class details (date, time, venue, address, postcode), the Joining details box on each class, and your own message in Profile.',
        ],
      },
      {
        heading: 'Booking confirmation',
        body: [
          'When: straight after they pay.',
          "What it shows: the course name, the date and start time, where (the venue name, address and postcode from the class), their booking reference, the class's joining details if you have added any, and your message from Profile.",
          'When someone books several ticket types, or adds shop items, in one order, they get a single confirmation with a "Your order" list of everything they bought and the total, not one email per ticket.',
        ],
        images: [
          {
            src: '/help/emails/email-1-confirmation.png',
            alt: 'A booking confirmation email with the class details, a Joining details box and a note from the trainer',
            caption: 'Booking confirmation, with joining details and a note from the trainer.',
          },
        ],
      },
      {
        heading: 'Reminder the day before',
        body: [
          'When: 24 hours before the class starts, so a 10:00 class reminds at 10:00 the day before. Not sent if someone books less than 24 hours ahead.',
          'What it shows: the course name, date, time, where, their reference, and the joining details.',
        ],
        images: [
          {
            src: '/help/emails/email-2-day-before.png',
            alt: 'The day-before reminder email',
            caption: 'Reminder the day before.',
          },
        ],
      },
      {
        heading: 'Reminder two hours before',
        body: [
          'When: two hours before the class starts. If someone books later than that, this one is skipped, as their confirmation has only just arrived.',
          'What it shows: the course name, time, date, where, and the joining details. It tells them you will have the QR code for the medical form at the class. The QR code itself is not in the email.',
        ],
        images: [
          {
            src: '/help/emails/email-3-hour-before.png',
            alt: 'The two-hour reminder email',
            caption: 'Reminder two hours before.',
          },
        ],
      },
      {
        heading: 'Where each detail comes from',
        body: [
          'Date and time: the class date and start time.',
          'Where: the venue name, then the address and postcode, as entered on the class. Check these read well together, for example "Oakfield Village Hall, 12 Church Lane, GU51 1AA".',
          'Joining details: the box of that name on the class. Use it for anything people need before they arrive, such as signing in at reception to avoid a parking fine, where to park, what to bring, or the Zoom link for an online class.',
          'Your message: Profile, "Your message on confirmation emails". It is the same on every booking, and appears on the confirmation only.',
        ],
      },
      {
        heading: 'Adding joining details to a class',
        steps: [
          'Open the class from Courses and click "Edit course" (or fill it in when you create the class).',
          'Type your details in "Joining details for people who book". Web links become clickable in the email.',
          'Save. Reminders that have not gone yet will include it. A confirmation that has already been sent is not sent again, so if people have already booked, they will see it on their reminders.',
        ],
        body: [
          'Joining details only ever go to people who have booked. They never show on the booking page, so a Zoom link is safe here.',
        ],
      },
      {
        heading: 'When you change a class',
        body: [
          'If you change the date, time or address of a class and choose "Save and email", each person with a confirmed booking gets one email within about five minutes. It says the details of their class have changed, shows the new date, time and venue with their booking reference, and tells them their place is still confirmed.',
          'Only confirmed bookings are emailed. Someone who started to book and did not finish paying, or whose booking was cancelled, does not get it. The number on the "Save and email" button is the number of emails that will go.',
          'To check what went to a customer, open their booking and look at the "Emails" card. It lists every email for that booking, when it was sent and whether it has been opened.',
        ],
      },
      {
        heading: 'Bookings you add yourself',
        body: [
          'A booking you add with "Add booking" (phone, cash, cheque or invoice) gets the reminder the day before, but no confirmation, no two-hour reminder and no follow-ups, because you have usually already spoken to them. Tell them anything they need yourself.',
        ],
      },
      {
        heading: 'After the class',
        body: [
          'Seven hours after the class ends they get a thank-you email with useful links. Then a short refresher on one topic at a time: anaphylaxis at 4 weeks, choking at 10, head injuries at 16, CPR at 22, febrile convulsions at 28, burns at 34, a quiz at 40 weeks, and two refresher-course reminders at about 46 and 47 weeks.',
          'These are the same for everyone and written by HQ. They go to the person who booked, and to anyone who ticks "I\'d like to receive emails" on the medical form. Anyone can unsubscribe with the link at the bottom.',
        ],
        images: [
          {
            src: '/help/emails/email-4-thank-you.jpg',
            alt: 'The top of the thank-you email sent after a class',
            caption: 'Thank-you email (top of it).',
          },
          {
            src: '/help/emails/email-5-refresher.png',
            alt: 'The choking refresher email',
            caption: 'One of the refreshers.',
          },
        ],
      },
      {
        heading: 'What you get',
        body: [
          'A "New booking" email every time someone books one of your classes, with who, what, when and how much they paid. Bookings you add yourself send you one too.',
          "The email has a \"View this booking in the portal\" link that opens that booking, with the customer's email address and phone number. Contact details stay in the portal and are never put in the email, because emails get forwarded and kept on phones. If you're signed out, the link opens the booking once you've signed in.",
          'An order with several ticket types or shop items sends you one email, listing every ticket and item in it and the total paid.',
        ],
      },
    ],
    related: ['managing-courses', 'booking-links', 'medical-qr'],
  },
  {
    slug: 'medical-qr',
    title: 'Your medical form QR code',
    summary:
      'You have one QR code, the same one for every class you run. Print it once and display it at every session.',
    keywords: [
      'qr',
      'qr code',
      'medical',
      'medical form',
      'health',
      'declaration',
      'instructor number',
      'print',
      'laminate',
      'photo',
      'photos',
      'photo consent',
      'consent',
      'certificate',
      'certificates',
      'certificate email',
      'attendee email',
      'attendee emails',
      'copy emails',
      'future classes',
      'review',
      'reviews',
    ],
    sections: [
      {
        heading: 'One QR, forever',
        body: [
          'You have a single, permanent QR code. It never changes. Find it on your Profile page, where it is always visible. It also appears on every course detail page.',
          'Print it or laminate it once. There is no need to reprint for each class, and no risk of a laminated QR becoming outdated.',
        ],
      },
      {
        heading: 'How it works',
        body: [
          'When an attendee scans the QR at your class, the medical form opens and automatically finds which of your classes is running that day. If you run two classes on the same day, the attendee sees a short list and picks the right one.',
          `Attendees who do not have a camera can type your instructor number directly at ${MEDICAL_HOST} instead.`,
        ],
      },
      {
        heading: 'More than one class at the same time',
        body: [
          'If you, or a freelancer working for you, have more than one class running that day, the form shows a list of them and each attendee taps theirs. The list shows the course type, start time and venue, so two classes at the same place and time look identical.',
          'In that case, tell the room which one to tap before they scan, for example "tap the first Level 3 Paediatric at 9:30". Freelancers need to do the same at their classes.',
          'Better still, avoid it: cancel any spare or duplicate class you are not running, so the list only shows the real one. Anyone who picks the wrong class still has their form saved, just against the other class. HQ can move it across if needed.',
        ],
      },
      {
        heading: 'The "who made the booking?" question',
        body: [
          'The medical form asks whether the attendee booked in advance or is a walk-in. This links each submission to the right booking record so you can match attendees to bookings later.',
        ],
      },
      {
        heading: 'What you can see',
        body: [
          "In the Customers section, the All contacts tab lists everyone who has submitted a medical form for your classes. For forms filled in from October 2026 you'll also see the email they gave and whether they're happy to hear from you about future classes. Earlier forms show the name only, because those attendees were told their email was used only for the safe running of the class.",
          'On the class page itself, the Medical declarations card lists everyone who has filled the form in for that class. Anyone whose answers need attention shows a "please speak to attendee" badge: the detail stays private by design, the attendee tells the trainer what they need to know on the day. For a class a freelancer delivers, check the card and brief them on who to speak to, exactly as if you were teaching it yourself. Each person also carries a photo badge, "photos OK" or "no photos", so you can see at a glance who is happy to be photographed.',
          'Health answers are kept confidential. They are encrypted and only HQ can unlock them for clinical or safeguarding reasons. Every unlock is logged automatically.',
        ],
      },
      {
        heading: 'Certificate emails',
        body: [
          'The medical form tells attendees, right under the email box: "Your trainer will use this to send your certificate and anything from the class." Giving an email is optional.',
          'On the class page, the Medical declarations card shows the email under each attendee who gave one. The "Copy emails" button copies all of them for that class, ready to paste into BCC. Use them for the certificate and anything to do with that class, such as handouts, a missed item or a follow-up about the session.',
          'Forms filled in before this change keep the promise they were made with. Between 1 October 2026 and the change, the form had a tick, "Email me about my certificate": those attendees show a "Certificate email" line, copied with "Copy certificate emails", and that address is for certificate information about that class only, not a mailing list. Forms filled in before 1 October 2026 show no email on the card.',
        ],
      },
      {
        heading: 'Future classes and reviews',
        body: [
          'The medical form also has an optional box, unticked to start with: "I\'m happy to hear from my trainer about future classes and to be asked for a review." Each attendee who gave an email shows "future classes: yes" or "future classes: no" on the class page, and the same answer shows in the Future classes column under Customers, All contacts.',
          'Only email someone about future classes, or ask them for a review, if they said yes. "Copy future-class emails" on the class page copies just those people. Everyone else\'s email is for their certificate and that class only. Always paste into BCC so attendees never see each other\'s addresses.',
          'The box is separate from "I\'d like to receive emails with useful content", which signs the attendee up to Daisy\'s own follow-up emails and is handled by HQ.',
        ],
      },
      {
        heading: 'Photo consent',
        body: [
          'The medical form asks each attendee whether they are happy to be photographed, and their answer shows on the class page as a "photos OK" or "no photos" badge next to their name. Check it before you take any group or end-of-class photos, and never photograph someone whose badge says no photos.',
          'Consent can change on the day, and that is fine. If someone ticked "no photos" on the form but is happy once they see it is just a quick photo at the end, that is their consent to give you in person and you can act on it. It works the other way too: if someone changes their mind against being photographed, respect that on the spot. The form is where they start, not a rule that traps them. If you want a record, add a quick note to the booking.',
        ],
      },
      {
        heading: 'Every class must be in the portal',
        body: [
          'The QR works by finding which of your classes runs that day, so a class that is not in the portal cannot be signed into. That includes school jobs and classes a freelancer delivers for you: create them as private classes, a couple of minutes each, and the QR offers them automatically alongside anything else that day. It is also what keeps your reporting, your insurance position, and the data rules straight.',
        ],
      },
    ],
    related: ['customers-contacts', 'getting-started'],
  },

  {
    slug: 'customers-contacts',
    title: 'Customers and contacts',
    summary:
      'How to view people who have booked with you, and those who have submitted medical forms.',
    keywords: [
      'customers',
      'contacts',
      'booked customers',
      'all contacts',
      'medical form',
      'email',
      'history',
      'follow-up',
      'opt-in',
    ],
    sections: [
      {
        heading: 'The Customers page',
        body: [
          'Go to Customers in the navigation. The page has two views toggled by the buttons at the top.',
        ],
      },
      {
        heading: 'Booked customers',
        body: [
          'The "Booked customers" view shows everyone who has completed a booking for one of your courses. Each row shows name, email, phone, postcode, and booking count.',
          'Click "History" on any row to expand that customer\'s booking history inline.',
        ],
      },
      {
        heading: 'All contacts',
        body: [
          'The "All contacts" view combines booked customers with people who have submitted a medical form for your classes. People who only appear from a medical form are labelled "from medical form". Their email is shown only if they filled in the medical form from October 2026; earlier forms show the name only.',
          'The Future classes column shows the attendee\'s answer on the medical form: "yes" means they are happy to hear from you about future classes and to be asked for a review, "no" means they are not. A dash means they were never asked, because they filled in an older form or only booked.',
          'This gives you a fuller picture of people who have engaged with your sessions, even if they attended as part of a group booking made by someone else.',
        ],
      },
      {
        heading: 'Emailing your attendees',
        body: [
          'If you email attendees about future classes or ask for a review, only use people whose Future classes column says "yes", and always BCC so addresses are never shared between customers. The health answers on the medical form are never a contact list: they are collected only to run the class safely, they stay encrypted, and only HQ can see them.',
          'A quick way to collect addresses: on a class page\'s "Who\'s booked" list, click an email address and it copies to your clipboard.',
        ],
      },
      {
        heading: 'Marketing follow-ups',
        body: [
          'Attendees who opt in during the medical form process automatically receive a follow-up email series from Daisy. You do not need to manage this manually.',
        ],
      },
    ],
    related: ['medical-qr', 'bookings'],
  },

  {
    slug: 'discount-codes',
    title: 'Discount codes',
    summary: 'How to create, edit, and deactivate promotional codes for customers.',
    keywords: [
      'discount',
      'promo',
      'code',
      'percentage',
      'fixed',
      'voucher',
      'create code',
      'checkout',
      'promotion',
    ],
    sections: [
      {
        heading: 'Creating a code',
        body: ['Go to Discounts and click "+ Create code". A dialog opens.'],
        steps: [
          'Enter a code. It will be uppercased automatically, for example "SUMMER25".',
          'Choose whether it is a percentage off or a fixed pound amount off.',
          'Enter the value.',
          'Optionally set start and end dates and a maximum number of uses.',
          'Optionally tick one or more Course types to limit the code to those courses. Leave them all unticked for every course. A code cannot be limited to one venue.',
          'Click "Create code" to save.',
        ],
      },
      {
        heading: 'Editing or deactivating a code',
        body: [
          'Click Edit at the end of any row in the Discounts list. The same dialog opens with the existing values filled in, and you can change anything, including the dates and the maximum number of uses.',
          'There is no delete button. To get rid of a code, untick "Active" and save, as below.',
          'To stop a code working without deleting it, untick "Active" and save. Inactive codes are stored but cannot be redeemed at checkout.',
        ],
      },
      {
        heading: 'What customers see',
        body: [
          'On the booking page, customers enter their discount code in the code field before completing payment. The price updates in real time to show the reduced amount. Expired, inactive, or used-up codes are rejected with a clear message.',
          "A code comes off class bookings only. It can't be used on shop items such as e-learning or books. That changes on 1 January, when codes will work on shop items too (see What's coming). When someone books several ticket types in one order, the code applies to all their tickets together and counts as one use.",
        ],
      },
    ],
    related: ['bookings', 'managing-courses'],
  },

  {
    slug: 'moving-from-bookwhen',
    title: 'Moving from BookWhen',
    summary:
      'Bring your upcoming classes and their bookings across from BookWhen in one upload, then run it again on switchover morning to catch any new ones.',
    keywords: [
      'bookwhen',
      'migration',
      'switchover',
      'import',
      'attendances',
      'export',
      'carry over',
      'existing bookings',
      'cancel subscription',
    ],
    sections: [
      {
        heading: 'Before you start',
        steps: [
          'Log in: go to app.daisyfirstaid.com, click "Sign in with Google" and use your daisyfirstaid.com email. There is no password. If you cannot get in, contact HQ straight away.',
          'Connect Stripe: go to Payments and click "Connect with Stripe". Card payments from customers cannot reach you until this is done.',
        ],
      },
      {
        heading: 'Step 1: import your upcoming classes (do this once)',
        steps: [
          'In BookWhen, go to Bookings.',
          'Set the Start date to today and the End date to about a month after switchover. These dates filter by the class date, not the booking date.',
          'Set the status filter to Completed, then click Search.',
          'Click Options, then Export attendances (CSV), and download the file. It must be Export attendances, not Export bookings, because only the attendances file has the class dates.',
          'In your portal, open Import, upload that file, check the preview, and click Confirm. It creates your upcoming classes and everyone booked onto them, marked as paid.',
        ],
      },
      {
        heading: 'A couple of things to know',
        body: [
          'Any class with no bookings yet will not be in the file. Add those with "Schedule a course".',
          'If the preview is not sure of a class type, pick the right one from the dropdown before you confirm.',
          'Online classes come across without a venue. Set those up however you need.',
        ],
      },
      {
        heading: 'Step 2: do it again on switchover morning',
        steps: [
          'Between your first import and switchover, more people will book on BookWhen.',
          'On the morning of switchover, run the exact same export and upload it again.',
          'It will not create duplicates. Every BookWhen booking has its own reference, so anything already imported is skipped and only the new bookings are added. You can run the import as many times as you like.',
        ],
      },
      {
        heading: 'Stop adding to BookWhen',
        body: [
          'From now on, add all new classes only to the new system. Leave existing BookWhen listings live until switchover day so customers can still book through them, but do not create any new events on BookWhen.',
        ],
      },
      {
        heading: 'On switchover day',
        steps: [
          'First thing that morning, switch off your BookWhen booking pages (hide or close the event listings in your BookWhen account).',
          "The Daisy website's postcode search will point at the new system from that morning.",
          'Share booking links for your classes from the course detail pages using "Copy link" or "Send via WhatsApp".',
        ],
      },
      {
        heading: 'The week after switchover',
        steps: [
          'Keep your BookWhen account open for one more week in case you need to look anything up, but leave the booking pages switched off.',
          "Download your BookWhen history for your own records using BookWhen's export function.",
          'After that week, cancel your BookWhen subscription.',
        ],
      },
      {
        heading: 'Where your BookWhen habit lives now',
        body: [
          'Most of us built our own way of doing things on BookWhen. Here is where each habit goes on the new system.',
          'The hidden section customers saw after booking (Zoom links, joining details): use the Joining details box on the class. It goes out on the booking confirmation and both reminders, only to people who have booked, so a Zoom link is safe there. Never put a Zoom link in the class description, that shows before anyone pays.',
          'Booking several ticket types in one go: customers can choose a mix of ticket types and add your shop items in one checkout.',
          'The monthly income sheet: the Merchandise page and your bookings replace it, everything you sell is recorded as it happens.',
          'Emailing customers before and after class yourself: the system already sends the confirmation, a day-before reminder, a reminder two hours before and a post-class email with recap links automatically, so check "Emails your customers get" before writing your own.',
        ],
      },
    ],
    related: ['connecting-stripe', 'managing-courses', 'bookings', 'booking-links'],
  },

  {
    slug: 'selling-merchandise',
    title: 'Selling merchandise',
    summary:
      'How to sell books at your classes, record standalone sales, adjust prices for postage, and correct mistakes.',
    keywords: [
      'merchandise',
      'merch',
      'book',
      'books',
      'book sale',
      'sell books',
      'first aid book',
      'paediatric book',
      'record sale',
      'product',
      'products',
      'rrp',
      'postage',
      'upsell',
      'combined ticket',
      'cash',
      'card',
      'franchise fee',
      'delete sale',
    ],
    sections: [
      {
        heading: 'Selling a book with a class place (the easy in-class path)',
        body: [
          'If you regularly sell books alongside class places, the simplest route is a combined ticket type. The customer books and pays for both in one go, and the book revenue is captured with the booking automatically, so there is nothing extra to record.',
        ],
        steps: [
          'Open the class from the Courses list.',
          'Scroll to the ticket types section and click "Add ticket type".',
          'Name it clearly, for example "Class ticket + Paediatric First Aid book".',
          'Set the price to the class price plus the book price (for example, a £30 class plus a £5 book is £35).',
          'Set "Seats used" to 1, the book does not take up a space.',
          'Save. The combined ticket now appears on the booking page for customers to choose.',
        ],
      },
      {
        heading: 'Recording a standalone sale',
        body: [
          'Use the Merchandise page whenever a book is sold on its own, for example cash on the day, a card payment at a class, or a book posted to a customer.',
          'Orders customers place online from your shop are recorded for you, so do not record them again. You get an email for every online shop order, and it shows on the Sales tab with the buyer\'s name, email and phone. E-learning buyers need setting up on elearnhere within 48 hours. See "Your online shop: books and e-learning".',
        ],
        steps: [
          'Go to Merchandise in the navigation and click "Record sale".',
          'Choose the product. The unit price fills in automatically from the recommended retail price.',
          'Enter the quantity and adjust the unit price if needed.',
          'Choose how the customer paid: Cash, Card, or Other.',
          'Check the date sold, it defaults to today.',
          'Optionally link the sale to the class it was sold at, and add a note.',
          'Click "Record sale". The running total updates as you type so you can check it before saving.',
        ],
      },
      {
        heading: 'Recording a sale from a class page',
        body: [
          'You can also record a sale directly from a class. Open the class from the Courses list and click "Record book sale" at the top. The same form opens with that class already selected, so the sale is linked to the right session automatically.',
        ],
      },
      {
        heading: 'Adjusting the price for postage or discounts',
        body: [
          'The unit price starts at the recommended retail price but you can change it freely. If you post a book to a customer, add the postage to the unit price (for example £5.00 plus £2.00 postage is £7.00). If you give a discount, enter the reduced price. Use the note field to record why the price differs.',
        ],
      },
      {
        heading: 'Correcting mistakes',
        body: [
          'If you record a sale incorrectly, delete it and record it again. In the Merchandise list, click the bin icon on the row and confirm. Then click "Record sale" and enter the correct details.',
          'Deletion is blocked once the sale falls in a period that has already been billed, because your monthly franchise fee has been calculated on it. If that happens you will see a message asking you to contact HQ, and they can correct it for you.',
        ],
      },
      {
        heading: 'New products',
        body: [
          'The product list is set by HQ and is the same across the whole network. If you would like a new item added to the catalogue, or a price changed, contact HQ and they can update it for everyone.',
        ],
      },
    ],
    related: ['online-shop', 'managing-courses', 'bookings', 'getting-help'],
  },
  {
    slug: 'online-shop',
    title: 'Your online shop: books and e-learning',
    summary:
      'Sell books and e-learning from your booking page, on sale any time with no date to pick, send a link to one item, and how e-learning buyers get their access.',
    keywords: [
      'e-learning',
      'elearning',
      'e learning',
      'online course',
      'online courses',
      'my shop',
      'shop',
      'available any time',
      'book',
      'books',
      'sell online',
      'digital',
      'add your own item',
      'show on my booking page',
      'access details',
      'item link',
      'link to one item',
      'share an item',
      'copy link',
      'add to your order',
      'buy with a class',
      'shop order',
      'new shop order',
      'who bought',
      'buyer',
      'delivery address',
      'post a book',
      'postage',
      'order email',
      'elearnhere',
      '48 hours',
    ],
    sections: [
      {
        heading: 'What your shop is for',
        body: [
          'Not everything you sell is a class on a date. Books and e-learning can be sold from your booking page at any time, so a parent who missed a class can still buy from you at 10pm on a Tuesday. They show in a separate section for things customers can buy any time, apart from your dated classes, because there is no date to pick.',
        ],
      },
      {
        heading: 'Set up your shop',
        body: [
          'Open Merchandise and go to the My shop tab. You can price up anything in the shared catalogue, or add your own item. The price is yours to set, in pounds, and it does not change what any other franchisee charges.',
        ],
        steps: [
          'Go to Merchandise, then the My shop tab.',
          'To sell a catalogue item, click it, set your price and a VAT rate if you are VAT registered, and save.',
          'To add something of your own, click "Add your own item", give it a Name, choose the Type, add a Description, and set the price.',
        ],
      },
      {
        heading: 'Adding an e-learning course',
        body: [
          'When you add your own item, set Type to "E-learning course". The Description is what customers see on your booking page, and Fulfilment notes are for anything they should know, for example how long their access lasts.',
          "E-learning is delivered by hand, not automatically. Every e-learning purchase, HQ courses included, tells the customer their access details will follow separately, usually within 48 hours, and you enrol them yourself. If HQ has set a course link on one of its items, that link is added to the customer's email as well.",
          'An HQ item keeps HQ\'s name and can be in your shop once. To sell the same course under your own names, for example "Duty of Care e-learning" and "Parent e-learning", add each one as your own item with Type set to "E-learning course".',
        ],
      },
      {
        heading: 'Show an item on your booking page',
        body: [
          'Nothing sells until you switch it on. Open the item from My shop and turn on "Show on my booking page". Anything left switched off stays invisible to customers, so you only ever show what you want to sell.',
        ],
      },
      {
        heading: 'Send a link to one item',
        body: [
          'Every item that is showing on your booking page has a link of its own, which opens straight onto that item, ready to buy. It is ideal for sending an e-learning course to a school, club or nursery without them scrolling past your classes.',
          'In My shop, find the item and use the buttons in the Item link column: "Copy link" copies it to your clipboard, and "Send via WhatsApp" opens WhatsApp with the link in a message. The buttons only appear once the item is switched on with "Show on my booking page". If you later switch the item off, anyone using its link sees a message that it is not available, with your other classes and items underneath.',
          'Customers who press Back on the item see your full booking page: your classes, then everything under "Available any time".',
          'To send your whole shop instead, use the "Your shop link" card at the top of My shop, which also has Copy link and Send via WhatsApp buttons.',
        ],
        steps: [
          'Go to Merchandise, then the My shop tab.',
          'Check the item shows "Online" under On booking page. If not, click it and turn on "Show on my booking page".',
          'In the Item link column for that item, click "Copy link" and paste it into your email, or click "Send via WhatsApp".',
        ],
      },
      {
        heading: 'When someone buys from your shop',
        body: [
          'You get an email for every online shop order, titled "New shop order", with the item, the quantity, what they paid, and the buyer\'s name, email address and phone number.',
          "The order also shows in the portal: go to Merchandise, then the Sales tab. Online orders show the buyer's name, email and phone in the Buyer column, with the date of the order, and you can search the list by the buyer's name or email.",
          'For e-learning, the customer has been told their access details will follow within 48 hours. Please set them up on elearnhere within that time.',
          'For a book or anything else you post, the customer gives their UK delivery address on the payment page, so you don\'t need to ask for it. It\'s on the "New shop order" email under "Post to", and in the Buyer column on the Sales tab. Their confirmation tells them you\'ll post it to that address. Items bought with a class booking don\'t ask for an address, because you hand them over on the day.',
        ],
      },
      {
        heading: 'Sold with a class booking',
        body: [
          'When someone books one of your classes online, the items showing on your booking page are offered under "Add to your order", so they can buy a book or an e-learning course in the same payment as their tickets. Only your own items are offered on your classes.',
          "The sale appears under Merchandise as an online sale against that class. The customer's single booking confirmation lists the items, with the same wording about e-learning access as a sale on its own, so you still enrol e-learning buyers yourself. Your new booking email lists the items too, so there is no separate shop order email for these.",
        ],
      },
      {
        heading: 'Sold something in person?',
        body: [
          'For a book, kit or anything else sold face to face, use "Record sale" on the Merchandise page, or "Record book sale" on the class page. In-person sales sit alongside your online ones in your figures and exports. See "Selling merchandise" for the full detail on recording sales.',
        ],
      },
    ],
    related: ['selling-merchandise', 'managing-courses', 'getting-help'],
  },

  {
    slug: 'whats-coming',
    title: "What's coming",
    summary:
      'Changes that are agreed and on their way, with the date each one arrives. If you were about to ask for one of these, it is already planned.',
    upcoming: true,
    keywords: [
      'coming soon',
      'planned',
      'roadmap',
      'november',
      'december',
      'places',
      'new franchisee',
      'leaver',
      'follow up emails',
      'follow-up emails',
      'scheduled emails',
      'stop emails',
      'refresher emails',
      "children's class",
      'discount',
      'discount code',
      'e-learning discount',
      'discounts to e-learning',
      'discount on e-learning',
      'discounts on e-learning',
      'discount for e-learning',
      'codes on shop items',
      'promo code',
      'voucher',
      'mobile number',
      'phone number',
      'customer email',
      'booking email',
      'venue',
      'location',
      'bookings page',
    ],
    sections: [
      {
        heading: 'Adding new franchisees and removing leavers (1 December, for HQ)',
        body: [
          "HQ will be able to set up a new franchisee with their postcode areas, and release a leaver's areas, straight from the HQ portal.",
        ],
      },
      {
        heading: "Customer's email and mobile in your new-booking email (1 December)",
        body: [
          "Your new-booking email will include the customer's email address and mobile number, and replying to it will go straight to the customer, so you don't need to open the portal to get in touch.",
        ],
      },
      {
        heading: 'Class venue and time on the Bookings list (1 December)',
        body: [
          "The Bookings list will show the venue and start time under each class name, so you can see at a glance where everyone is booked. To see everyone on one class, open the class and look under Who's booked.",
        ],
      },
      {
        heading: 'Discount codes on e-learning and shop items (1 January)',
        body: [
          'Discount codes will work on your shop items, including e-learning courses and books, as well as on classes. You will be able to make a code for particular items, or for everything, and customers will enter it at checkout in the same way.',
        ],
      },
      {
        heading: 'Choosing which classes get follow-up emails (1 January)',
        body: [
          "HQ will be able to switch the follow-up emails (the thank-you, refreshers and quiz sent in the months after a class) on or off for each type of course, so classes like children's or workplace courses don't get emails written for parents. You'll also be able to stop the follow-up emails for a single booking from its booking page. This is the change for when scheduled emails to a booker don't suit the class, for example a children's class.",
        ],
      },
      {
        heading: 'Asking for something else',
        body: [
          'If what you need is not on this page or elsewhere in Help, use the triage form. New features go to Jenni and HQ to decide, and once agreed they are added here with a date.',
        ],
      },
    ],
    related: ['bookings', 'getting-help'],
  },

  {
    slug: 'getting-help',
    title: 'Getting help',
    summary: 'Check these guides first, then use the triage form if you are still stuck.',
    keywords: [
      'help',
      'support',
      'contact',
      'stuck',
      'problem',
      'issue',
      'log in',
      'stripe',
      'website',
      'hq',
      'triage',
      'triage form',
      'email',
      'question',
    ],
    sections: [
      {
        heading: 'Check these guides first',
        body: [
          'Most questions are answered in the guides in this Help section. Use the search box at the top to find what you need.',
        ],
      },
      {
        heading: 'Quick answers to common questions',
        body: [
          'Cannot log in: make sure you are clicking "Sign in with Google" and using your @daisyfirstaid.com email, the same one HQ has for you. There is no password. If it still will not let you in, send the triage form (it works without logging in).',
          'Customer cannot pay by card: check that your Stripe account is connected. Go to Payments, the status should show "Connected". If it shows the "Connect with Stripe" button, complete that step first.',
          'My class is not showing on the Daisy website: the class must be set to Public, the date must be in the future, and there must be at least one space remaining. Open the class in Courses and check the visibility and capacity settings.',
        ],
      },
      {
        heading: 'Asking a question or reporting a problem',
        body: [
          'If the guides do not answer your question, use the triage form: https://simmance.ai/triage?client=daisy. This is the only route for questions, problems and requests about the portal and the booking pages, so please use it every time, even for a quick question.',
          'The form gives every question a reference number, so nothing gets lost, it goes straight to the people who can fix it, and HQ can see what has been asked. It also suggests the Help sections that match your question as you type, which often answers it there and then.',
          'Please do not email HQ or the developer directly about the portal, even if you have had an email from them before. Emails sent outside the form are not logged and will be pointed back to the form, so they take longer to answer. Replying to an email about a reference you already have is fine.',
          'When you fill it in, say which class or booking it is about (the date and name are enough) and add a screenshot if you can. That is usually all we need to find it.',
        ],
      },
    ],
    related: ['getting-started', 'connecting-stripe', 'managing-courses'],
  },
];

/** Look up a single article by slug. Returns undefined if not found. */
export function findArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}

/**
 * Stable id for a section heading, used both for the <h2 id> in HelpArticle
 * and for the `anchor` field in help-index.json, so a link built off the
 * index always lands on the right section.
 */
export function sectionAnchor(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
