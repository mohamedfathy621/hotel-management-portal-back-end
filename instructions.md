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
