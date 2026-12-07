i want you to make a repo for a hotel managment system back end in node js + express you will use to following format

1- Model + routes + controller archtucire pattern , a service layer for advanced bussniess logic , prisma for ORM and configure it intiality with a sqllite database , zod for validation middleware , JWT authentication and the user model will have roles

2- the intial git commits sequence should be like this
A- initial setup where you set up a node js project install requried packages and set the base project folder archticure

    B- intiaite prisma and configure it

    C- implement a base user model for jwt and configure and implement jwt base endpoint (login,logout,refresh) and base user model endpoints (register,activate/deactivate)

    D- set basic validation for the endpoints you created

3- the managment portal will have (branches,reservations,clients,rooms) and will follow this data model intially

    A- branches{
        Id: uniqure uuid
        location : string
        name : string

        reservations : many reservations for one branch
        rooms : many rooms for one branch
    }

    B- client{
        ID: unique uuid
        name: string
        phone : string follows phone numbers validation +XX Nx where +XX is the code and Nx the rest of the phone number should be unique
        email: email should be unique
        reservations : many reservations for one client
    }

    C- room {
        id : unique uuid
        roomNumber : unique string
        branch: foreign key to branch id
        type: enum studio | double | king | penthouse
        reservation : one reservation for one room Nullable
        price: number
    }

    D- reservation{
        id:unqiure uuid
        dateFrom : date
        dateTo : date
        cleint: one client for one reservation
        room : one room for on reservation nullable
        discount : number from 1 to 100 (percentage)
    }

    implement this models then create a migration for them and a prisma generator then generate a commit

4- base endpoints for portal
A- a CRUD model for branches
B- a CRUD model for rooms
C- a CRUD model for reservations
D- as for clients only update , read  
 you will create this endpoints as a base starting point , implement relevant validation for now for this endpoints following the architcure of the project and add bussniess logic related to clients , when a reservation is made if a client id is not provided the rest of the client data should be provided except for room number and this will create a new client when deleting a reservation if a cleint then has zero reservations the client should be deleted also rooms can be updated to set reservation id and reservation id can be nullable

    after you implement this you will commit a base implementation for this

    V 0.0

V 1.0.0

1- implement a temporary login mechanism for clients that follows this pattern

    A- a staff member sends a request to the back end with the reservation id

    B- an email is sent to the client with a link to the portal website containg an OTP

    C- the client then enters a password and a user account is set up for him where he can login with his email and his new password

    D- on the reservation end date the temporary account should be deleted and cannot log in again

2-implement an activites model , implement CRUD for it and then implement an acitivites reservation table and implement CRUD for it

activites model
{
id unique uuid
name string
descritpion string
price string
}

activites reservation model{
id unique uuid
date date
clientId : foreign id for client table
totalPersons: number
price : number
discount : number from 1 to 100 (percent)
}

3- implement a dynamic form mechanich by using this models don't implement any thing more than this models for now and if you think they need any adjustments add them using this following realtion

a form has multiple questions , a folder contains multiple answers , each form answered conatins a target id such as a reservation id used to load forms realting to this reservation

form model
{
id: unique uuid
name : string
questions : many questions for one form
}

question model{
id:unuique uuid
type: text | number | select | multiple chocies
options : nullable an array of options that must contain atleast one valid option when the question type is select or multiple choices
}

answers model{
id : unique uuid
questionId : foriegn key for question
value : text | number | option index | nullable
createdAt: date
folderId: foregein key to folders model
}

folders model{
id: unique uuid
targetId: string
createdAt:date
}

4- use the websocket service to send live notifications called room service requested by following this pattern

    A- client sends a room service request to the server
    B- a live notification is sent to the logged in staff
    C- a staff resolves the request and a live notification is sent to the client

5- a staff member can start a chat with some of the cleints

6- a staff member sends an alert the cleint that the buffet is open request and a live notification is broadcasted to the clients

7- implement an attractions models

attraction model{
id: UUID
name: string
description : string
location : string
distance:string
branchID: foreign key to a branch
}

8-use the implemented form table to implement this following form with STUB questions for now

    A- a PR form filled by the client
    B- a staff review form filled by the client
    C- a branch reivew form filled by the client

9- implement a resturnat model and a items model and an orders model and implement crud for them

resturant model
{
id :UUID
name : string
branchId: foreign key to branch
}

items {
id : uuid
name : string
description : string
price : string
menu : foriegn key to resturant
}

orders model{
id :uuid
total price :number
date : date
createdAt: date
items: array containg a list of ids of items
resturant id : foreign key to resturant
}
