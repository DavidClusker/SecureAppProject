import { test, expect } from '@playwright/test';

const baseURL = 'http://localhost:3000';

// Generate unique test account details
const testID = Date.now();
const username = 'testuser' + testID;
const email = username + '@example.com';
const password = 'TestPassword123!';

const postTitle = 'Playwright Test Post ' + testID;
const postContent = 'This is an automated test blog post.';
const commentContent = 'This is an automated test comment.';

// Run tests in order
test.describe.configure({ mode: 'serial' });

// Reusable login function
async function login(page, loginInput = username) {
    await page.goto(baseURL + '/login.html');

    await page.locator('#username').fill(loginInput);
    await page.locator('#password').fill(password);

    await page.getByRole('button', { name: 'Login' }).click();

    await expect(page).toHaveURL(baseURL + '/dashboard');

    // Wait for session and CSRF token to load
    await expect(page.locator('#welcomeMessage'))
        .toContainText('Welcome back');

    await expect(page.locator('#postCsrfToken'))
        .not.toHaveValue('');
}

// TEST 1 - Application accessibility
test('Application is accessible', async ({ page }) => {
    const response = await page.goto(baseURL);

    expect(response.status()).toBe(200);
});

// TEST 2 - Unauthorised access
test('Unauthorised dashboard access is denied', async ({ page }) => {
    await page.goto(baseURL + '/dashboard');

    await expect(page.getByText('Access Denied')).toBeVisible();
});

// TEST 3 - User registration
test('User registration is successful', async ({ page }) => {
    await page.goto(baseURL + '/register.html');

    await page.locator('#username').fill(username);
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);

    const registration = page.waitForResponse(response =>
        response.url() === baseURL + '/register' &&
        response.request().method() === 'POST'
    );

    await page.getByRole('button', { name: 'Register' }).click();

    const response = await registration;

    expect(response.status()).toBeLessThan(400);

    // Confirm the registered account can log in
    await login(page);
});

// TEST 4 - Login using username
test('Login using username is successful', async ({ page }) => {
    await login(page);

    await expect(page.locator('#welcomeMessage'))
        .toContainText(username);
});

// TEST 5 - Login using email
test('Login using email is successful', async ({ page }) => {
    await login(page, email);

    await expect(page.locator('#welcomeMessage'))
        .toContainText(username);
});

// TEST 6 - Incorrect password
test('Incorrect password is rejected', async ({ page }) => {
    await page.goto(baseURL + '/login.html');

    await page.locator('#username').fill(username);
    await page.locator('#password').fill('WrongPassword123');

    const loginResponse = page.waitForResponse(response =>
        response.url() === baseURL + '/login' &&
        response.request().method() === 'POST'
    );

    await page.getByRole('button', { name: 'Login' }).click();

    const response = await loginResponse;

    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);

    await expect(page.locator('#message')).not.toBeEmpty();
    await expect(page).toHaveURL(baseURL + '/login.html');

    await page.goto(baseURL + '/dashboard');
    await expect(page.getByText('Access Denied')).toBeVisible();
});

// TEST 7 - Create blog post
test('Blog post is created successfully', async ({ page }) => {
    await login(page);

    await page.locator('#title').fill(postTitle);
    await page.locator('#content').fill(postContent);

    await page.getByRole('button', { name: 'Create Post' }).click();

    await expect(page.locator('#blogPosts'))
        .toContainText(postTitle);

    await expect(page.locator('#blogPosts'))
        .toContainText(postContent);
});

// TEST 8 - Submit comment
test('Comment is submitted successfully', async ({ page }) => {
    await login(page);

    const post = page.locator('.post').filter({
        has: page.getByRole('heading', {
            name: postTitle,
            exact: true
        })
    });

    await post.getByPlaceholder('Leave a comment...')
        .fill(commentContent);

    await post.getByRole('button', {
        name: 'Submit Comment'
    }).click();

    await expect(post.locator('.comment'))
        .toContainText(commentContent);
});

// TEST 9 - Search blog posts
test('Search returns matching blog post', async ({ page }) => {
    await login(page);

    await page.goto(
        baseURL + '/search.html?q=' +
        encodeURIComponent(postTitle)
    );

    await expect(page.locator('#searchMessage'))
        .toContainText(postTitle);

    await expect(page.locator('#results'))
        .toContainText(postTitle);
});

// TEST 10 - Logout and access control
test('Logout destroys authenticated session', async ({ page }) => {
    await login(page);

    await page.locator('#logoutButton').click();

    await expect(page).toHaveURL(baseURL + '/login.html');

    await page.goto(baseURL + '/dashboard');

    await expect(page.getByText('Access Denied')).toBeVisible();
});