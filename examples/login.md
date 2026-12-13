---
title: How login works
---

A short tour of a login, with the change that adds a rate limit. The service in this example is made up.

## The parts

```flow title="Who talks to whom"
Browser [shape=pill] -> API: POST /login
API -> Over limit? [shape=decision]
Over limit? -> Users [shape=db]: no, find user
Over limit? -> Refuse [tone=bad]: yes
Users -> Session [tone=good]: password fits
Session --> Browser: cookie
API -> API: log the try
```

## One login, step by step

```sequence title="A good login"
Browser -> API: POST /login (name, password)
API -> Limiter: count this try
Limiter --> API: 3 of 10
API -> Users: find by name
Users --> API: user and password hash
note API: compares the hash in constant time
API -> API: create the session
API --> Browser: 200 with a session cookie
```

## The change

```diff src="login.diff"
```

```callout type=warn title="Look at this first"
The limit counts per **name**, not per address. Somebody can lock out a user on purpose.
```

## The choice

```compare title="Where to keep the counter"
## In memory
+ no new service
- every process has its own count
- a restart forgets everything
## In Redis
One more service to run, and one count for everybody.
+ exact with many processes
- login stops when it is down, unless you decide otherwise
```

```table title="What happens at the limit"
| Tries in a minute | Answer | Header |
| ---: | --- | --- |
| 10 | `200` or `401` | none |
| 11 | `429` | `Retry-After: 60` |
```

## The plan

```stats
Files: 4 | 1 new, 1 renamed, 1 deleted
Limit: 10 | tries per name and minute
Answer at the limit: 429 | with Retry-After
```

```steps
1. [x] Count the tries
2. [x] Answer 429 at the limit
3. [ ] Count per address too
   This closes the lock-out problem from the warning above.
```
