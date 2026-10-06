-- Steps are found by a stable key from now on, never by their wording.
--
-- Five actions used to locate steps by matching an exact title out of the knowledge base:
-- "Approve the budget", "Send the invitations", "Send a reminder", "Send the thank-yous",
-- "Say when it goes live", "Close the event" and "Write down what the money is for". Renaming
-- any of those in src/lib/knowledge quietly stopped the automation behind it, with no error.
--
-- The code prefers the key and falls back to the old title, so nothing stops working while this
-- is rolled out. These updates give the steps that already exist their key.

alter table steps add column if not exists step_key text;

update steps set step_key = 'event-named'      where step_key is null and title = 'Name the event, pick the date, guess the headcount';
update steps set step_key = 'budget-reviewed'  where step_key is null and title = 'Go through the starting budget';
update steps set step_key = 'budget-approved'  where step_key is null and title = 'Approve the budget';
update steps set step_key = 'guest-list-built' where step_key is null and title = 'Build the guest list';
update steps set step_key = 'gone-live'        where step_key is null and title = 'Say when it goes live';
update steps set step_key = 'invitations-sent' where step_key is null and title = 'Send the invitations';
update steps set step_key = 'reminder-sent'    where step_key is null and title = 'Send a reminder to anyone who has not replied';
update steps set step_key = 'thank-yous-sent'  where step_key is null and title = 'Send the thank-yous';
update steps set step_key = 'closed'           where step_key is null and title = 'Close the event';
update steps set step_key = 'purpose-written'  where step_key is null and title = 'Write down what the money is for and the target';
