from app.limits import RateLimiter


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_allows_up_to_limit_then_blocks():
    clock = Clock()
    limiter = RateLimiter(3, 60, clock)
    assert [limiter.retry_after("u") for _ in range(3)] == [0, 0, 0]
    assert limiter.retry_after("u") > 0


def test_other_users_are_counted_separately():
    limiter = RateLimiter(1, 60, Clock())
    assert limiter.retry_after("a") == 0
    assert limiter.retry_after("b") == 0
    assert limiter.retry_after("a") > 0


def test_window_passes():
    clock = Clock()
    limiter = RateLimiter(1, 60, clock)
    assert limiter.retry_after("u") == 0
    clock.now += 61
    assert limiter.retry_after("u") == 0
