# PulseBoard

PulseBoard is a single-page social feed demo built with HTML, CSS, JavaScript, and Bootstrap 5. The application works fully on the client side and stores its data in the browser `localStorage`.

## Features

- User registration and login
- Post creation
- Follow and unfollow other users
- Personalized feed based on subscriptions
- Public post browsing
- Restricted posts with access requests
- Post editing and deletion by the author
- Tags with filtering and sorting
- Comments on accessible posts

## Tech Stack

- HTML5
- CSS3
- Bootstrap 5
- Vanilla JavaScript
- LocalStorage API

## Quick Start

1. Open `index.html` in a browser.
2. Use one of the seeded demo accounts:
   - `alice` / `1234`
   - `bob` / `1234`
   - `carol` / `1234`

## Data Storage

All application state is stored in browser `localStorage`:

- users
- posts
- access requests
- current session

## Project Structure

```text
.
|-- index.html
|-- README.md
|-- ANALYSIS.md
`-- assets
    |-- app.js
    `-- styles.css
```

## Notes

- This project is intended for demo and educational use.
- Authentication and access control are implemented on the client side only.
- Clearing browser storage resets the seeded data and current session.
