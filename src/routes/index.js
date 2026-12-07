const { Router } = require('express');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const branchRoutes = require('./branch.routes');
const roomRoutes = require('./room.routes');
const reservationRoutes = require('./reservation.routes');
const clientRoutes = require('./client.routes');
const clientAccessRoutes = require('./clientAccess.routes');
const activityRoutes = require('./activity.routes');
const activityReservationRoutes = require('./activityReservation.routes');
const formRoutes = require('./form.routes');
const formSubmissionRoutes = require('./formSubmission.routes');
const attractionRoutes = require('./attraction.routes');
const restaurantRoutes = require('./restaurant.routes');
const itemRoutes = require('./item.routes');
const orderRoutes = require('./order.routes');
const roomServiceRoutes = require('./roomService.routes');
const chatRoutes = require('./chat.routes');
const announcementRoutes = require('./announcement.routes');
const clientFormRoutes = require('./clientForm.routes');

const router = Router();

router.get('/health', (req, res) => {
  res.json({ success: true, status: 'ok' });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/client-access', clientAccessRoutes);

// Management portal
router.use('/branches', branchRoutes);
router.use('/rooms', roomRoutes);
router.use('/reservations', reservationRoutes);
router.use('/clients', clientRoutes);
router.use('/activities', activityRoutes);
router.use('/activity-reservations', activityReservationRoutes);
router.use('/forms', formRoutes);
router.use('/form-submissions', formSubmissionRoutes);
router.use('/attractions', attractionRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/menu-items', itemRoutes);
router.use('/orders', orderRoutes);

// Guest services (CLIENT accounts) + staff handling
router.use('/room-service', roomServiceRoutes);
router.use('/chats', chatRoutes);
router.use('/announcements', announcementRoutes);
router.use('/client-forms', clientFormRoutes);

module.exports = router;
