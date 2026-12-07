const UserModel = require('./user.model');
const RefreshTokenModel = require('./refreshToken.model');
const BranchModel = require('./branch.model');
const ClientModel = require('./client.model');
const RoomModel = require('./room.model');
const ReservationModel = require('./reservation.model');
const ClientInviteModel = require('./clientInvite.model');
const ActivityModel = require('./activity.model');
const ActivityReservationModel = require('./activityReservation.model');
const FormModel = require('./form.model');
const FolderModel = require('./folder.model');
const RoomServiceRequestModel = require('./roomServiceRequest.model');
const { ConversationModel, ChatMessageModel } = require('./conversation.model');
const AttractionModel = require('./attraction.model');
const RestaurantModel = require('./restaurant.model');
const ItemModel = require('./item.model');
const OrderModel = require('./order.model');

module.exports = {
  UserModel,
  RefreshTokenModel,
  BranchModel,
  ClientModel,
  RoomModel,
  ReservationModel,
  ClientInviteModel,
  ActivityModel,
  ActivityReservationModel,
  FormModel,
  FolderModel,
  RoomServiceRequestModel,
  ConversationModel,
  ChatMessageModel,
  AttractionModel,
  RestaurantModel,
  ItemModel,
  OrderModel,
};
