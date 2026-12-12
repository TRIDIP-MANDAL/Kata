# fail

# pass
# npm --prefix client exec -- vitest run tests/integration/auth/login. 
# test.js > ./tests/reports/auth/login.txt
# fail
# npm --prefix client exec -- vitest run tests/integration/auth/register.test.js 
# > ./tests/tmp/auth/register.txt
# > ./tests/reports/auth/register.txt
# pass
# npm --prefix client exec -- vitest run tests/integration/auth/register. 
# test.js > ./tests/tmp/auth/register.txt
# sh test_runner.sh
# npm --prefix client exec -- vitest run tests/integration/auth/authContext.test.js
# > ./tests/tmp/auth/authContext.txt
# > ./tests/reports/auth/authContext.txt
# npm --prefix client exec -- vitest run tests/integration/events/dashbrdUpcmngEvens.test.js
# > ./tests/tmp/events/dashbrdUpcmngEvens.txt
# > ./tests/reports/events/dashbrdUpcmngEvens.txt

# npm --prefix client exec -- vitest run tests/integration/events/searchFilterEvents.test.js
# > ./tests/tmp/events/searchFilterEvents.txt
# > ./tests/reports/events/searchFilterEvents.txt

# npm --prefix client exec -- vitest run tests/integration/bookings/book.test.js
# > ./tests/tmp/bookings/book.txt
# > ./tests/reports/bookings/book.txt

# npm --prefix client exec -- vitest run tests/integration/bookings/myBookings.test.js
# > ./tests/tmp/bookings/myBookings.txt
# > ./tests/reports/bookings/myBookings.txt

# npm --prefix client exec -- vitest run tests/integration/admin/eventOptions.test.js
# > ./tests/tmp/admin/eventOptions.txt
# > ./tests/reports/admin/eventOptions.txt

# npm --prefix client exec -- vitest run tests/integration/admin/addEvent.test.js
# > ./tests/tmp/admin/addEvent.txt
# > ./tests/reports/admin/addEvent.txt

# npm --prefix client exec -- vitest run tests/integration/admin/updateEvent.test.js
# > ./tests/tmp/admin/updateEvent.txt
# > ./tests/reports/admin/updateEvent.txt

# npm --prefix client exec -- vitest run tests/integration/admin/deleteEvent.test.js
# > ./tests/tmp/admin/deleteEvent.txt
# > ./tests/reports/admin/deleteEvent.txt

npm --prefix client exec -- vitest run tests/integration/admin/addSeats.test.js
# > ./tests/tmp/admin/addSeats.txt
# > ./tests/reports/admin/addSeats.txt